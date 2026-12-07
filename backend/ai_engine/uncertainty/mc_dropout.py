import math
import torch
import torch.nn as nn
import torch.nn.functional as F


def _enable_dropout_only(model: nn.Module):
    model.eval()
    for module in model.modules():
        if isinstance(module, nn.Dropout):
            module.train()


def estimate_mc_uncertainty(
    model: nn.Module, input_tensor: torch.Tensor, num_passes: int = 8
) -> dict:
    """
    Runs T stochastic forward passes with Monte-Carlo Dropout enabled.
    Computes mean class probabilities and normalized predictive entropy.
    """
    _enable_dropout_only(model)
    probs_list = []

    with torch.no_grad():
        for _ in range(num_passes):
            logits = model(input_tensor)
            probs = F.softmax(logits, dim=1).squeeze(0)
            probs_list.append(probs)

    model.eval()

    stacked = torch.stack(probs_list, dim=0)  # (T, num_classes)
    mean_probs = stacked.mean(dim=0)
    std_probs = stacked.std(dim=0).mean().item()

    # Predictive Entropy H(y|x) normalized by log(5) to [0, 1]
    eps = 1e-8
    entropy = -torch.sum(mean_probs * torch.log(mean_probs + eps)).item()
    max_entropy = math.log(len(mean_probs))
    normalized_uncertainty = round(entropy / max_entropy, 4)

    if normalized_uncertainty >= 0.70:
        category = "High Uncertainty"
        review_flag = True
        recommendation = "AI prediction has high uncertainty. Professional ophthalmologist review is recommended."
    elif normalized_uncertainty >= 0.40:
        category = "Moderate Uncertainty"
        review_flag = True
        recommendation = "Moderate prediction uncertainty. Secondary clinician review is advised."
    else:
        category = "Low Uncertainty"
        review_flag = False
        recommendation = "Low prediction uncertainty under current model weights."

    return {
        "mean_probabilities": [round(p, 4) for p in mean_probs.tolist()],
        "predictive_entropy": round(entropy, 4),
        "uncertainty_score": normalized_uncertainty,
        "prediction_std": round(std_probs, 4),
        "uncertainty_category": category,
        "manual_review_flag": review_flag,
        "num_passes": num_passes,
        "calculation_method": "Monte-Carlo Dropout (Normalized Predictive Entropy)",
        "recommendation": recommendation,
    }