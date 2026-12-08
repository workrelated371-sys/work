from typing import Dict, Any
from backend.app.schemas.evaluation import TokenUsageDetail


class TokenTracker:
    @staticmethod
    def track(input_tokens: int, output_tokens: int, is_estimated: bool = False) -> TokenUsageDetail:
        total = input_tokens + output_tokens
        return TokenUsageDetail(
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=total,
            is_estimated=is_estimated
        )

    @staticmethod
    def estimate_from_text(prompt: str, response: str) -> TokenUsageDetail:
        # Standard rough heuristic: ~4 characters per token
        inp = max(1, len(prompt) // 4)
        out = max(1, len(response) // 4)
        return TokenUsageDetail(
            input_tokens=inp,
            output_tokens=out,
            total_tokens=inp + out,
            is_estimated=True
        )
