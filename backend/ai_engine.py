import io
import json
import numpy as np
from PIL import Image
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# Attempt to load MobileNetV3-Small for deep visual embeddings; fallback to RGB color histogram
try:
    import torch
    import torchvision.models as models
    import torchvision.transforms as transforms

    _weights = models.MobileNet_V3_Small_Weights.DEFAULT
    _model = models.mobilenet_v3_small(weights=_weights)
    _model.classifier = torch.nn.Sequential(torch.nn.Identity())  # Output 576-dim feature vector
    _model.eval()
    _preprocess = _weights.transforms()
    USE_DEEP_VISION = True
except Exception:
    USE_DEEP_VISION = False

torch = None
_model = None
_preprocess = None

# Attempt to load MobileNetV3-Small for deep visual embeddings; fallback to RGB color histogram
try:
    import torch
    import torchvision.models as models
    import torchvision.transforms as transforms

    _weights = models.MobileNet_V3_Small_Weights.DEFAULT
    _model = models.mobilenet_v3_small(weights=_weights)
    _model.classifier = torch.nn.Sequential(torch.nn.Identity())  # Output 576-dim feature vector
    _model.eval()
    _preprocess = _weights.transforms()
    USE_DEEP_VISION = True
except Exception:
    USE_DEEP_VISION = False

def extract_image_embedding(image_bytes: bytes) -> list[float]:
    """Extracts a normalized visual feature vector from raw image bytes."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    if USE_DEEP_VISION and torch is not None and _model is not None and _preprocess is not None:
        tensor = _preprocess(img).unsqueeze(0)
        with torch.no_grad():
            vec = _model(tensor).squeeze().numpy()
    else:
        # Lightweight 3D RGB color histogram fallback (512 dims)
        img_resized = img.resize((128, 128))
        arr = np.asarray(img_resized)
        hist, _ = np.histogramdd(
            arr.reshape(-1, 3), bins=(8, 8, 8), range=((0, 256), (0, 256), (0, 256))
        )
        vec = hist.flatten()

    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec.astype(float).tolist()


def compute_visual_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Computes cosine similarity (0.0 to 1.0) between two image embeddings."""
    if not vec_a or not vec_b:
        return 0.0
    a = np.array(vec_a, dtype=float)
    b = np.array(vec_b, dtype=float)
    if a.shape != b.shape:
        return 0.0
    denom = np.linalg.norm(a) * np.linalg.norm(b)
    if denom == 0:
        return 0.0
    score = float(np.dot(a, b) / denom)
    return max(0.0, min(1.0, score))


def rank_candidate_matches(
    query_text: str,
    query_category: str,
    query_embedding: list[float] | None,
    candidate_items: list[dict],
) -> list[dict]:
    """
    Hybrid AI Matching Algorithm:
    - If image is provided: 70% Visual Cosine Similarity + 30% Text/Category Similarity
    - If text-only: 100% Text/Category Similarity
    """
    if not candidate_items:
        return []

    corpus = [
        f"{item['category']} {item['description']} {item['area_found']}"
        for item in candidate_items
    ]
    full_query = f"{query_category or ''} {query_text or ''}".strip()

    text_scores = np.zeros(len(candidate_items))
    if full_query:
        vectorizer = TfidfVectorizer(stop_words="english")
        try:
            tfidf_matrix = vectorizer.fit_transform(corpus + [full_query]).toarray()  # type: ignore
            text_scores = cosine_similarity(tfidf_matrix[-1:], tfidf_matrix[:-1]).flatten()
        except ValueError:
            text_scores = np.zeros(len(candidate_items))

    results = []
    for idx, item in enumerate(candidate_items):
        t_score = float(text_scores[idx])
        if query_category and item["category"].lower() == query_category.lower():
            t_score = min(1.0, t_score + 0.25)

        v_score = 0.0
        if query_embedding and item.get("image_embedding"):
            stored_vec = json.loads(item["image_embedding"])
            v_score = compute_visual_similarity(query_embedding, stored_vec)
            combined = (0.70 * v_score) + (0.30 * t_score)
        else:
            combined = t_score

        confidence_pct = round(combined * 100, 1)
        if confidence_pct >= 15.0:
            item_copy = dict(item)
            item_copy.pop("image_embedding", None)
            item_copy.pop("sensitive_details", None)  # Enforce public masking rule
            item_copy["confidence_score"] = confidence_pct
            item_copy["visual_score"] = round(v_score * 100, 1)
            item_copy["text_score"] = round(t_score * 100, 1)
            results.append(item_copy)

    results.sort(key=lambda x: x["confidence_score"], reverse=True)
    return results