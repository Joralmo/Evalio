from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
from typing import Any

import cv2
import numpy as np


EPSILON = 1e-6
MICRO_CNN_CLASS_ORDER = ["empty", "filled", "uncertain"]


@dataclass(frozen=True)
class BubbleMicroCnnPrediction:
    label: str
    confidence: float
    probabilities: dict[str, float]


class BubbleMicroCnnModel:
    def __init__(
        self,
        *,
        version: str,
        input_size: int,
        class_order: list[str],
        conv_channels: list[int],
        conv_weights: list[np.ndarray],
        conv_biases: list[np.ndarray],
        dense_weight: np.ndarray,
        dense_bias: np.ndarray,
        training_summary: dict[str, Any] | None = None,
    ) -> None:
        self.model_type = "bubble_fill_micro_cnn"
        self.backend = "micro_cnn"
        self.version = version
        self.input_size = int(input_size)
        self.class_order = list(class_order)
        self.conv_channels = list(conv_channels)
        self.conv_weights = [weights.astype(np.float32) for weights in conv_weights]
        self.conv_biases = [bias.astype(np.float32) for bias in conv_biases]
        self.dense_weight = dense_weight.astype(np.float32)
        self.dense_bias = dense_bias.astype(np.float32)
        self.training_summary = training_summary or {}

    @classmethod
    def train(
        cls,
        *,
        samples: list[tuple[np.ndarray, str]],
        input_size: int = 32,
        epochs: int = 18,
        batch_size: int = 24,
        learning_rate: float = 0.003,
        weight_decay: float = 0.0001,
        seed: int = 17,
        training_summary: dict[str, Any] | None = None,
    ) -> "BubbleMicroCnnModel":
        if not samples:
            raise ValueError("No hay muestras suficientes para entrenar el micro-CNN.")

        images = np.stack(
            [cls.prepare_image(image, input_size=input_size) for image, _label in samples],
            axis=0,
        ).astype(np.float32)
        class_order = list(MICRO_CNN_CLASS_ORDER)
        label_to_index = {label: index for index, label in enumerate(class_order)}
        targets = np.array(
            [label_to_index.get(label, 0) for _image, label in samples],
            dtype=np.int64,
        )
        class_counts = np.bincount(targets, minlength=len(class_order)).astype(np.int64)
        conv_channels = [8, 16, 24]
        rng = np.random.default_rng(seed)

        conv_weights = [
            cls._init_conv(rng, out_channels=conv_channels[0], in_channels=1),
            cls._init_conv(rng, out_channels=conv_channels[1], in_channels=conv_channels[0]),
            cls._init_conv(rng, out_channels=conv_channels[2], in_channels=conv_channels[1]),
        ]
        conv_biases = [
            np.zeros(conv_channels[0], dtype=np.float32),
            np.zeros(conv_channels[1], dtype=np.float32),
            np.zeros(conv_channels[2], dtype=np.float32),
        ]
        priors = (class_counts.astype(np.float32) + 1.0) / (
            float(class_counts.sum()) + float(len(class_order))
        )
        dense_weight = cls._init_dense(rng, in_features=conv_channels[2], out_features=len(class_order))
        dense_bias = np.log(np.maximum(priors, EPSILON)).astype(np.float32)

        model = cls(
            version="bubble-fill-micro-cnn/v1",
            input_size=input_size,
            class_order=class_order,
            conv_channels=conv_channels,
            conv_weights=conv_weights,
            conv_biases=conv_biases,
            dense_weight=dense_weight,
            dense_bias=dense_bias,
            training_summary=training_summary,
        )
        metrics = model._fit(
            images=images,
            targets=targets,
            epochs=epochs,
            batch_size=batch_size,
            learning_rate=learning_rate,
            weight_decay=weight_decay,
            seed=seed,
            class_counts=class_counts,
        )
        summary = dict(training_summary or {})
        summary.update(
            {
                "backend": "micro_cnn",
                "inputSize": int(input_size),
                "epochs": int(epochs),
                "batchSize": int(batch_size),
                "learningRate": float(learning_rate),
                "weightDecay": float(weight_decay),
                "classCounts": {
                    label: int(class_counts[index])
                    for index, label in enumerate(class_order)
                },
                "classWeights": metrics["classWeights"],
                "finalLoss": round(float(metrics["loss"]), 6),
                "finalAccuracy": round(float(metrics["accuracy"]), 6),
            }
        )
        model.training_summary = summary
        return model

    @classmethod
    def from_json_file(cls, path: str | Path) -> "BubbleMicroCnnModel":
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        layers = raw.get("convolutionLayers", [])
        if not isinstance(layers, list) or len(layers) != 3:
            raise ValueError("El micro-CNN de burbujas no tiene capas convolucionales válidas.")

        conv_weights: list[np.ndarray] = []
        conv_biases: list[np.ndarray] = []
        conv_channels: list[int] = []
        for layer in layers:
            if not isinstance(layer, dict):
                raise ValueError("Capa convolucional inválida en el micro-CNN.")
            weights = np.array(layer.get("weights", []), dtype=np.float32)
            bias = np.array(layer.get("bias", []), dtype=np.float32)
            if weights.ndim != 4 or bias.ndim != 1:
                raise ValueError("Pesos o bias inválidos en el micro-CNN.")
            conv_weights.append(weights)
            conv_biases.append(bias)
            conv_channels.append(int(weights.shape[0]))

        dense = raw.get("dense", {})
        if not isinstance(dense, dict):
            raise ValueError("La capa densa del micro-CNN es inválida.")

        return cls(
            version=str(raw.get("version", "") or "").strip(),
            input_size=int(raw.get("inputSize", 32) or 32),
            class_order=[
                str(item)
                for item in raw.get("classOrder", [])
                if str(item or "").strip()
            ]
            or list(MICRO_CNN_CLASS_ORDER),
            conv_channels=conv_channels,
            conv_weights=conv_weights,
            conv_biases=conv_biases,
            dense_weight=np.array(dense.get("weights", []), dtype=np.float32),
            dense_bias=np.array(dense.get("bias", []), dtype=np.float32),
            training_summary=raw.get("trainingSummary", {}),
        )

    @staticmethod
    def prepare_image(image: np.ndarray, *, input_size: int) -> np.ndarray:
        if image.ndim == 3:
            image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        if image.shape[0] != input_size or image.shape[1] != input_size:
            interpolation = (
                cv2.INTER_AREA
                if image.shape[0] >= input_size and image.shape[1] >= input_size
                else cv2.INTER_CUBIC
            )
            image = cv2.resize(image, (input_size, input_size), interpolation=interpolation)
        normalized = image.astype(np.float32)
        if normalized.size > 0 and float(normalized.max()) > 1.5:
            normalized = normalized / 255.0
        normalized = np.clip(normalized, 0.0, 1.0)
        return (1.0 - normalized).astype(np.float32)

    @staticmethod
    def _init_conv(
        rng: np.random.Generator,
        *,
        out_channels: int,
        in_channels: int,
    ) -> np.ndarray:
        scale = math.sqrt(2.0 / float(in_channels * 3 * 3))
        return rng.normal(
            0.0,
            scale,
            size=(out_channels, in_channels, 3, 3),
        ).astype(np.float32)

    @staticmethod
    def _init_dense(
        rng: np.random.Generator,
        *,
        in_features: int,
        out_features: int,
    ) -> np.ndarray:
        scale = math.sqrt(2.0 / float(max(in_features, 1)))
        return rng.normal(
            0.0,
            scale,
            size=(in_features, out_features),
        ).astype(np.float32)

    def _fit(
        self,
        *,
        images: np.ndarray,
        targets: np.ndarray,
        epochs: int,
        batch_size: int,
        learning_rate: float,
        weight_decay: float,
        seed: int,
        class_counts: np.ndarray,
    ) -> dict[str, Any]:
        num_samples = int(images.shape[0])
        batch_size = max(1, int(batch_size))
        epochs = max(1, int(epochs))
        learning_rate = float(learning_rate)
        weight_decay = max(0.0, float(weight_decay))
        rng = np.random.default_rng(seed)
        class_weights = self._compute_class_weights(class_counts)
        optimizer_state = self._create_optimizer_state()
        step = 0

        for _epoch in range(epochs):
            order = rng.permutation(num_samples)
            for start in range(0, num_samples, batch_size):
                batch_indices = order[start:start + batch_size]
                batch_images = images[batch_indices]
                batch_targets = targets[batch_indices]
                probabilities, cache = self._forward(batch_images)
                grads, _loss = self._backward(
                    probabilities=probabilities,
                    targets=batch_targets,
                    cache=cache,
                    class_weights=class_weights,
                    weight_decay=weight_decay,
                )
                step += 1
                self._apply_adam(
                    gradients=grads,
                    optimizer_state=optimizer_state,
                    step=step,
                    learning_rate=learning_rate,
                )

        probabilities, cache = self._forward(images)
        _grads, final_loss = self._backward(
            probabilities=probabilities,
            targets=targets,
            cache=cache,
            class_weights=class_weights,
            weight_decay=weight_decay,
            compute_only=True,
        )
        accuracy = float((probabilities.argmax(axis=1) == targets).mean())
        return {
            "loss": float(final_loss),
            "accuracy": accuracy,
            "classWeights": {
                label: round(float(class_weights[index]), 6)
                for index, label in enumerate(self.class_order)
            },
        }

    def _compute_class_weights(self, class_counts: np.ndarray) -> np.ndarray:
        weights = np.zeros_like(class_counts, dtype=np.float32)
        present_mask = class_counts > 0
        if not present_mask.any():
            return np.ones_like(class_counts, dtype=np.float32)

        total = float(class_counts[present_mask].sum())
        present_classes = float(present_mask.sum())
        weights[present_mask] = np.sqrt(
            total / np.maximum(class_counts[present_mask].astype(np.float32) * present_classes, 1.0)
        )
        weights[present_mask] /= float(weights[present_mask].mean() or 1.0)
        return np.maximum(weights, EPSILON)

    def _forward(self, images: np.ndarray) -> tuple[np.ndarray, dict[str, Any]]:
        inputs = images[:, None, :, :].astype(np.float32)
        conv1, conv1_cache = self._conv2d_forward(inputs, self.conv_weights[0], self.conv_biases[0])
        relu1, relu1_mask = self._relu_forward(conv1)
        pool1, pool1_cache = self._maxpool2x2_forward(relu1)

        conv2, conv2_cache = self._conv2d_forward(pool1, self.conv_weights[1], self.conv_biases[1])
        relu2, relu2_mask = self._relu_forward(conv2)
        pool2, pool2_cache = self._maxpool2x2_forward(relu2)

        conv3, conv3_cache = self._conv2d_forward(pool2, self.conv_weights[2], self.conv_biases[2])
        relu3, relu3_mask = self._relu_forward(conv3)

        pooled = relu3.mean(axis=(2, 3))
        logits = np.matmul(pooled, self.dense_weight) + self.dense_bias
        probabilities = self._softmax(logits)
        cache = {
            "relu3": relu3,
            "pooled": pooled,
            "conv1": conv1_cache,
            "conv2": conv2_cache,
            "conv3": conv3_cache,
            "relu1_mask": relu1_mask,
            "relu2_mask": relu2_mask,
            "relu3_mask": relu3_mask,
            "pool1": pool1_cache,
            "pool2": pool2_cache,
        }
        return probabilities, cache

    def _backward(
        self,
        *,
        probabilities: np.ndarray,
        targets: np.ndarray,
        cache: dict[str, Any],
        class_weights: np.ndarray,
        weight_decay: float,
        compute_only: bool = False,
    ) -> tuple[dict[str, np.ndarray], float]:
        batch_size = int(targets.shape[0])
        sample_weights = class_weights[targets]
        normalizer = float(sample_weights.sum() or batch_size)
        clipped = np.clip(probabilities[np.arange(batch_size), targets], EPSILON, 1.0)
        cross_entropy = -np.log(clipped)
        loss = float(np.sum(cross_entropy * sample_weights) / normalizer)

        gradients: dict[str, np.ndarray] = {}
        if compute_only:
            regularization = 0.5 * weight_decay * sum(
                float(np.sum(param * param))
                for param in [
                    *self.conv_weights,
                    self.dense_weight,
                ]
            )
            return gradients, loss + regularization

        grad_logits = probabilities.copy()
        grad_logits[np.arange(batch_size), targets] -= 1.0
        grad_logits *= (sample_weights / normalizer)[:, None]

        gradients["dense_weight"] = np.matmul(cache["pooled"].T, grad_logits) + (weight_decay * self.dense_weight)
        gradients["dense_bias"] = grad_logits.sum(axis=0)

        grad_pooled = np.matmul(grad_logits, self.dense_weight.T)
        relu3 = cache["relu3"]
        grad_relu3 = grad_pooled[:, :, None, None] / float(relu3.shape[2] * relu3.shape[3])
        grad_conv3 = grad_relu3 * cache["relu3_mask"]

        grad_pool2, gradients["conv_weight_2"], gradients["conv_bias_2"] = self._conv2d_backward(
            grad_conv3,
            cache["conv3"],
        )
        gradients["conv_weight_2"] += weight_decay * self.conv_weights[2]

        grad_relu2 = self._maxpool2x2_backward(grad_pool2, cache["pool2"])
        grad_conv2 = grad_relu2 * cache["relu2_mask"]
        grad_pool1, gradients["conv_weight_1"], gradients["conv_bias_1"] = self._conv2d_backward(
            grad_conv2,
            cache["conv2"],
        )
        gradients["conv_weight_1"] += weight_decay * self.conv_weights[1]

        grad_relu1 = self._maxpool2x2_backward(grad_pool1, cache["pool1"])
        grad_conv1 = grad_relu1 * cache["relu1_mask"]
        _grad_input, gradients["conv_weight_0"], gradients["conv_bias_0"] = self._conv2d_backward(
            grad_conv1,
            cache["conv1"],
        )
        gradients["conv_weight_0"] += weight_decay * self.conv_weights[0]

        regularization = 0.5 * weight_decay * sum(
            float(np.sum(param * param))
            for param in [
                *self.conv_weights,
                self.dense_weight,
            ]
        )
        return gradients, loss + regularization

    def _create_optimizer_state(self) -> dict[str, dict[str, np.ndarray]]:
        state: dict[str, dict[str, np.ndarray]] = {}
        for name, parameter in self._parameter_map().items():
            state[name] = {
                "m": np.zeros_like(parameter, dtype=np.float32),
                "v": np.zeros_like(parameter, dtype=np.float32),
            }
        return state

    def _parameter_map(self) -> dict[str, np.ndarray]:
        return {
            "conv_weight_0": self.conv_weights[0],
            "conv_bias_0": self.conv_biases[0],
            "conv_weight_1": self.conv_weights[1],
            "conv_bias_1": self.conv_biases[1],
            "conv_weight_2": self.conv_weights[2],
            "conv_bias_2": self.conv_biases[2],
            "dense_weight": self.dense_weight,
            "dense_bias": self.dense_bias,
        }

    def _apply_adam(
        self,
        *,
        gradients: dict[str, np.ndarray],
        optimizer_state: dict[str, dict[str, np.ndarray]],
        step: int,
        learning_rate: float,
    ) -> None:
        beta1 = 0.9
        beta2 = 0.999
        epsilon = 1e-8
        for name, parameter in self._parameter_map().items():
            gradient = gradients[name]
            state = optimizer_state[name]
            state["m"] = (beta1 * state["m"]) + ((1.0 - beta1) * gradient)
            state["v"] = (beta2 * state["v"]) + ((1.0 - beta2) * (gradient * gradient))
            mean_hat = state["m"] / (1.0 - (beta1 ** step))
            variance_hat = state["v"] / (1.0 - (beta2 ** step))
            parameter -= learning_rate * mean_hat / (np.sqrt(variance_hat) + epsilon)

    def predict(self, crop_gray: np.ndarray) -> BubbleMicroCnnPrediction:
        image = self.prepare_image(crop_gray, input_size=self.input_size)
        probabilities, _cache = self._forward(image[None, :, :])
        scores = probabilities[0]
        probability_map = {
            label: float(scores[index])
            for index, label in enumerate(self.class_order)
        }
        best_label, best_probability = max(probability_map.items(), key=lambda item: item[1])
        return BubbleMicroCnnPrediction(
            label=best_label,
            confidence=float(best_probability),
            probabilities=probability_map,
        )

    def to_json(self) -> dict[str, Any]:
        return {
            "modelType": self.model_type,
            "backend": self.backend,
            "version": self.version,
            "inputSize": self.input_size,
            "classOrder": list(self.class_order),
            "convChannels": list(self.conv_channels),
            "convolutionLayers": [
                {
                    "weights": self._round_array(weights),
                    "bias": self._round_array(bias),
                }
                for weights, bias in zip(self.conv_weights, self.conv_biases)
            ],
            "dense": {
                "weights": self._round_array(self.dense_weight),
                "bias": self._round_array(self.dense_bias),
            },
            "trainingSummary": self.training_summary,
        }

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(self.to_json(), ensure_ascii=False, indent=2), encoding="utf-8")

    @staticmethod
    def _round_array(array: np.ndarray) -> Any:
        return np.round(array.astype(np.float64), 8).tolist()

    @staticmethod
    def _softmax(logits: np.ndarray) -> np.ndarray:
        shifted = logits - logits.max(axis=1, keepdims=True)
        exp_values = np.exp(shifted)
        return exp_values / np.maximum(exp_values.sum(axis=1, keepdims=True), EPSILON)

    @staticmethod
    def _relu_forward(values: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        mask = values > 0.0
        return values * mask, mask.astype(np.float32)

    @staticmethod
    def _maxpool2x2_forward(values: np.ndarray) -> tuple[np.ndarray, dict[str, Any]]:
        batch_size, channels, height, width = values.shape
        reshaped = values.reshape(batch_size, channels, height // 2, 2, width // 2, 2)
        pooled = reshaped.max(axis=(3, 5))
        max_mask = reshaped == pooled[:, :, :, None, :, None]
        max_counts = np.maximum(max_mask.sum(axis=(3, 5), keepdims=True), 1)
        return pooled, {
            "mask": max_mask.astype(np.float32),
            "counts": max_counts.astype(np.float32),
            "inputShape": values.shape,
        }

    @staticmethod
    def _maxpool2x2_backward(gradient: np.ndarray, cache: dict[str, Any]) -> np.ndarray:
        expanded = gradient[:, :, :, None, :, None]
        distributed = expanded * cache["mask"] / cache["counts"]
        return distributed.reshape(cache["inputShape"]).astype(np.float32)

    @staticmethod
    def _conv2d_forward(
        inputs: np.ndarray,
        weights: np.ndarray,
        bias: np.ndarray,
    ) -> tuple[np.ndarray, dict[str, Any]]:
        padding = 1
        padded = np.pad(
            inputs,
            ((0, 0), (0, 0), (padding, padding), (padding, padding)),
            mode="constant",
        )
        batch_size, _channels, height, width = inputs.shape
        out_channels = weights.shape[0]
        output = np.zeros((batch_size, out_channels, height, width), dtype=np.float32)

        for kernel_y in range(3):
            for kernel_x in range(3):
                region = padded[:, :, kernel_y:kernel_y + height, kernel_x:kernel_x + width]
                output += np.einsum(
                    "nchw,oc->nohw",
                    region,
                    weights[:, :, kernel_y, kernel_x],
                    optimize=True,
                )

        output += bias[None, :, None, None]
        return output, {
            "inputs": inputs,
            "padded": padded,
            "weights": weights,
        }

    @staticmethod
    def _conv2d_backward(
        gradient: np.ndarray,
        cache: dict[str, Any],
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        inputs = cache["inputs"]
        padded = cache["padded"]
        weights = cache["weights"]
        batch_size, channels, height, width = inputs.shape
        padding = 1

        grad_inputs_padded = np.zeros_like(padded, dtype=np.float32)
        grad_weights = np.zeros_like(weights, dtype=np.float32)

        for kernel_y in range(3):
            for kernel_x in range(3):
                region = padded[:, :, kernel_y:kernel_y + height, kernel_x:kernel_x + width]
                grad_weights[:, :, kernel_y, kernel_x] = np.einsum(
                    "nchw,nohw->oc",
                    region,
                    gradient,
                    optimize=True,
                )
                grad_inputs_padded[:, :, kernel_y:kernel_y + height, kernel_x:kernel_x + width] += np.einsum(
                    "nohw,oc->nchw",
                    gradient,
                    weights[:, :, kernel_y, kernel_x],
                    optimize=True,
                )

        grad_bias = gradient.sum(axis=(0, 2, 3)).astype(np.float32)
        grad_inputs = grad_inputs_padded[
            :,
            :,
            padding:padding + height,
            padding:padding + width,
        ]
        return grad_inputs.astype(np.float32), grad_weights.astype(np.float32), grad_bias
