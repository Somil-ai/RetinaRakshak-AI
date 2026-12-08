import os
import glob
import cv2
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import cohen_kappa_score, confusion_matrix
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import transforms
from torchvision.models import efficientnet_b3, EfficientNet_B3_Weights

# 1. Auto-detect APTOS 2019 dataset path (Kaggle environment)
csv_matches = glob.glob("/kaggle/input/**/train.csv", recursive=True)
if not csv_matches:
    raise FileNotFoundError(
        "train.csv not found! Attach 'aptos2019-blindness-detection' under Input."
    )

CSV_PATH = csv_matches[0]
DATA_DIR = os.path.dirname(CSV_PATH)
IMG_DIR = os.path.join(DATA_DIR, "train_images")
print(f"Found CSV: {CSV_PATH}")
print(f"Found Images: {IMG_DIR}")

IMG_SIZE = 300
BATCH_SIZE = 16
EPOCHS = 12
LR = 3e-4
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
SAVE_PATH = "/kaggle/working/efficientnet_b3_dr.pth"

print(f"Training on: {DEVICE}")


# 2. Preprocessing (CLAHE + Circular/Border Crop)
def preprocess_fundus(image_bgr, size=IMG_SIZE):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    mask = gray > 10
    if np.any(mask):
        coords = np.argwhere(mask)
        y0, x0 = coords.min(axis=0)
        y1, x1 = coords.max(axis=0) + 1
        image_bgr = image_bgr[y0:y1, x0:x1]
    resized = cv2.resize(image_bgr, (size, size), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
    l_c, a_c, b_c = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = cv2.merge((clahe.apply(l_c), a_c, b_c))
    return cv2.cvtColor(enhanced, cv2.COLOR_LAB2RGB)


# 3. Dataset
class APTOSDataset(Dataset):
    def __init__(self, df, transform=None):
        self.df = df.reset_index(drop=True)
        self.transform = transform

    def __len__(self):
        return len(self.df)

    def __getitem__(self, idx):
        row = self.df.iloc[idx]
        img_path = os.path.join(IMG_DIR, f"{row['id_code']}.png")
        img_bgr = cv2.imread(img_path)
        img_rgb = preprocess_fundus(img_bgr, size=IMG_SIZE)
        if self.transform:
            img_rgb = self.transform(img_rgb)
        return img_rgb, torch.tensor(int(row["diagnosis"]), dtype=torch.long)


train_tf = transforms.Compose([
    transforms.ToPILImage(),
    transforms.RandomHorizontalFlip(),
    transforms.RandomVerticalFlip(),
    transforms.RandomRotation(15),
    transforms.ColorJitter(brightness=0.1, contrast=0.1),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])

val_tf = transforms.Compose([
    transforms.ToPILImage(),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


# 4. Model Architecture (matches backend/ai_engine/classification/model.py)
class DRClassifier(nn.Module):
    def __init__(self, num_classes=5, dropout_rate=0.3):
        super().__init__()
        self.backbone = efficientnet_b3(weights=EfficientNet_B3_Weights.DEFAULT)
        in_features = self.backbone.classifier[1].in_features
        self.backbone.classifier = nn.Sequential(
            nn.Dropout(p=dropout_rate, inplace=False),
            nn.Linear(in_features, num_classes),
        )

    def forward(self, x):
        return self.backbone(x)


# 5. Stratified 80/20 Split
df = pd.read_csv(CSV_PATH)
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
train_idx, val_idx = next(skf.split(df, df["diagnosis"]))
train_df, val_df = df.iloc[train_idx], df.iloc[val_idx]

train_loader = DataLoader(APTOSDataset(train_df, train_tf), batch_size=BATCH_SIZE, shuffle=True, num_workers=2)
val_loader = DataLoader(APTOSDataset(val_df, val_tf), batch_size=BATCH_SIZE, shuffle=False, num_workers=2)

counts = train_df["diagnosis"].value_counts().sort_index().values
class_weights = torch.tensor(counts.sum() / (5.0 * counts), dtype=torch.float32).to(DEVICE)

model = DRClassifier(num_classes=5).to(DEVICE)
criterion = nn.CrossEntropyLoss(weight=class_weights)
optimizer = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=1e-4)
scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=EPOCHS)

# 6. Training & Validation Loop
best_qwk = -1.0
for epoch in range(1, EPOCHS + 1):
    model.train()
    train_loss = 0.0
    for imgs, labels in train_loader:
        imgs, labels = imgs.to(DEVICE), labels.to(DEVICE)
        optimizer.zero_grad()
        loss = criterion(model(imgs), labels)
        loss.backward()
        optimizer.step()
        train_loss += loss.item()
    scheduler.step()

    model.eval()
    all_preds, all_labels = [], []
    with torch.no_grad():
        for imgs, labels in val_loader:
            preds = model(imgs.to(DEVICE)).argmax(dim=1).cpu().numpy()
            all_preds.extend(preds)
            all_labels.extend(labels.numpy())

    qwk = cohen_kappa_score(all_labels, all_preds, weights="quadratic")
    y_true_ref = [1 if y >= 2 else 0 for y in all_labels]
    y_pred_ref = [1 if y >= 2 else 0 for y in all_preds]
    tn, fp, fn, tp = confusion_matrix(y_true_ref, y_pred_ref).ravel()
    sens = tp / (tp + fn + 1e-8)
    spec = tn / (tn + fp + 1e-8)

    print(f"Epoch {epoch:02d}/{EPOCHS} | Loss: {train_loss/len(train_loader):.4f} | QWK: {qwk:.4f} | Ref-Sens: {sens:.3f} | Ref-Spec: {spec:.3f}")

    if qwk > best_qwk:
        best_qwk = qwk
        torch.save(model.state_dict(), SAVE_PATH)
        print(f"  -> Saved best weights (QWK: {best_qwk:.4f})")

print(f"\nTraining complete! Best QWK: {best_qwk:.4f}")