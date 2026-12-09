import os
import glob
import cv2
import numpy as np
import matplotlib.pyplot as plt
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
IMG_SIZE = 512
EPOCHS = 35
BATCH_SIZE = 4
LR = 1e-3
SAVE_PATH = "/kaggle/working/unet_idrid_lesions.pth"

# 4 Clinical Lesion Classes in IDRiD
LESION_KEYS = {
    "MA": "Microaneurysms",
    "HE": "Haemorrhages",
    "EX": "Hard Exudates",
    "SE": "Soft Exudates",
}

print(f"Training U-Net on: {DEVICE}", flush=True)

# 1. Auto-detect IDRiD Segmentation images & masks
all_imgs = glob.glob("/kaggle/input/**/*IDRiD_*.jpg", recursive=True)
train_imgs = sorted([p for p in all_imgs if "train" in p.lower() and "segmentation" in p.lower()])
val_imgs = sorted([p for p in all_imgs if "test" in p.lower() and "segmentation" in p.lower()])

if not train_imgs:
    # Fallback if folder isn't named 'segmentation'
    train_imgs = sorted([p for p in all_imgs if "train" in p.lower()])
    val_imgs = sorted([p for p in all_imgs if "test" in p.lower()])

if not train_imgs:
    raise FileNotFoundError("IDRiD segmentation images not found! Check attached dataset structure.")

all_masks = glob.glob("/kaggle/input/**/*IDRiD_*.tif", recursive=True) + \
            glob.glob("/kaggle/input/**/*IDRiD_*.png", recursive=True)

# Index masks by (image_stem, lesion_code)
mask_index = {}
for mpath in all_masks:
    fname = os.path.basename(mpath)
    for code in LESION_KEYS.keys():
        if f"_{code}." in fname:
            stem = fname.split(f"_{code}.")[0]
            mask_index[(stem, code)] = mpath

print(f"Found {len(train_imgs)} train images, {len(val_imgs)} test images, {len(mask_index)} lesion masks.", flush=True)

# 2. CLAHE Preprocessing (matches RetinaRakshak AI)
def preprocess_rgb(img_bgr, size=IMG_SIZE):
    resized = cv2.resize(img_bgr, (size, size), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
    l_c, a_c, b_c = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = cv2.merge((clahe.apply(l_c), a_c, b_c))
    rgb = cv2.cvtColor(enhanced, cv2.COLOR_LAB2RGB).astype(np.float32) / 255.0
    return rgb

class IDRiDSegDataset(Dataset):
    def __init__(self, img_paths, augment=False):
        self.img_paths = img_paths
        self.augment = augment

    def __len__(self):
        return len(self.img_paths)

    def __getitem__(self, idx):
        img_path = self.img_paths[idx]
        stem = os.path.splitext(os.path.basename(img_path))[0]
        img_bgr = cv2.imread(img_path)
        img = preprocess_rgb(img_bgr, IMG_SIZE)

        masks = np.zeros((4, IMG_SIZE, IMG_SIZE), dtype=np.float32)
        for c_idx, code in enumerate(LESION_KEYS.keys()):
            mpath = mask_index.get((stem, code))
            if mpath and os.path.exists(mpath):
                m = cv2.imread(mpath, cv2.IMREAD_GRAYSCALE)
                if m is not None:
                    m = cv2.resize(m, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_NEAREST)
                    masks[c_idx] = (m > 0).astype(np.float32)

        # Random flip augmentation
        if self.augment:
            if np.random.rand() > 0.5:
                img = np.fliplr(img).copy()
                masks = np.flip(masks, axis=2).copy()
            if np.random.rand() > 0.5:
                img = np.flipud(img).copy()
                masks = np.flip(masks, axis=1).copy()

        img_tensor = torch.from_numpy(img.transpose(2, 0, 1))
        return img_tensor, torch.from_numpy(masks)

# 3. Lightweight Pure-PyTorch U-Net (CPU-deployable)
class DoubleConv(nn.Module):
    def __init__(self, in_c, out_c):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(in_c, out_c, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_c, out_c, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
        )
    def forward(self, x):
        return self.net(x)

class LesionUNet(nn.Module):
    def __init__(self, in_channels=3, out_channels=4, base=32):
        super().__init__()
        self.enc1 = DoubleConv(in_channels, base)
        self.enc2 = DoubleConv(base, base * 2)
        self.enc3 = DoubleConv(base * 2, base * 4)
        self.enc4 = DoubleConv(base * 4, base * 8)
        self.pool = nn.MaxPool2d(2)
        self.bottleneck = DoubleConv(base * 8, base * 16)

        self.up4 = nn.ConvTranspose2d(base * 16, base * 8, 2, stride=2)
        self.dec4 = DoubleConv(base * 16, base * 8)
        self.up3 = nn.ConvTranspose2d(base * 8, base * 4, 2, stride=2)
        self.dec3 = DoubleConv(base * 8, base * 4)
        self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
        self.dec2 = DoubleConv(base * 4, base * 2)
        self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
        self.dec1 = DoubleConv(base * 2, base)
        self.head = nn.Conv2d(base, out_channels, 1)

    def forward(self, x):
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        e3 = self.enc3(self.pool(e2))
        e4 = self.enc4(self.pool(e3))
        b = self.bottleneck(self.pool(e4))
        d4 = self.dec4(torch.cat([self.up4(b), e4], dim=1))
        d3 = self.dec3(torch.cat([self.up3(d4), e3], dim=1))
        d2 = self.dec2(torch.cat([self.up2(d3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return self.head(d1)

# 4. BCE + Dice Loss (handles extreme pixel imbalance of tiny lesions)
class BCEDiceLoss(nn.Module):
    def __init__(self):
        super().__init__()
        self.bce = nn.BCEWithLogitsLoss()

    def forward(self, logits, targets):
        bce_loss = self.bce(logits, targets)
        probs = torch.sigmoid(logits)
        smooth = 1.0
        inter = (probs * targets).sum(dim=(2, 3))
        denom = probs.sum(dim=(2, 3)) + targets.sum(dim=(2, 3))
        dice_loss = 1.0 - ((2.0 * inter + smooth) / (denom + smooth)).mean()
        return 0.5 * bce_loss + 0.5 * dice_loss

train_loader = DataLoader(IDRiDSegDataset(train_imgs, augment=True), batch_size=BATCH_SIZE, shuffle=True, num_workers=2)
val_loader = DataLoader(IDRiDSegDataset(val_imgs, augment=False), batch_size=BATCH_SIZE, shuffle=False, num_workers=2)

model = LesionUNet(in_channels=3, out_channels=4, base=32).to(DEVICE)
criterion = BCEDiceLoss()
optimizer = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=1e-4)
scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=EPOCHS)

best_dice = -1.0
for epoch in range(1, EPOCHS + 1):
    model.train()
    tr_loss = 0.0
    for imgs, masks in train_loader:
        imgs, masks = imgs.to(DEVICE), masks.to(DEVICE)
        optimizer.zero_grad()
        loss = criterion(model(imgs), masks)
        loss.backward()
        optimizer.step()
        tr_loss += loss.item()
    scheduler.step()

    # Validation Dice per lesion class
    model.eval()
    inter_sum = np.zeros(4)
    union_sum = np.zeros(4)
    with torch.no_grad():
        for imgs, masks in val_loader:
            preds = (torch.sigmoid(model(imgs.to(DEVICE))) > 0.5).float().cpu().numpy()
            gt = masks.numpy()
            for c in range(4):
                inter_sum[c] += (preds[:, c] * gt[:, c]).sum()
                union_sum[c] += preds[:, c].sum() + gt[:, c].sum()

    dices = (2.0 * inter_sum + 1e-6) / (union_sum + 1e-6)
    mean_dice = dices.mean()
    print(f"Epoch {epoch:02d}/{EPOCHS} | Loss: {tr_loss/len(train_loader):.4f} | Mean Dice: {mean_dice:.4f} | MA:{dices[0]:.3f} HE:{dices[1]:.3f} EX:{dices[2]:.3f} SE:{dices[3]:.3f}", flush=True)

    if mean_dice > best_dice:
        best_dice = mean_dice
        torch.save(model.state_dict(), SAVE_PATH)

print(f"\nDone! Best Mean Dice: {best_dice:.4f} -> Saved to {SAVE_PATH}", flush=True)