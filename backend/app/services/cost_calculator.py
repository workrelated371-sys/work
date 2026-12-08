import logging
from typing import Dict, Any, Optional
from backend.app.core.database import get_db
from backend.app.schemas.pricing import get_default_pricing_profiles

logger = logging.getLogger(__name__)


class CostCalculatorService:
    def __init__(self):
        pass

    def get_model_pricing(self, model_id: str) -> Dict[str, float]:
        """
        Retrieves configured input and output prices per 1M tokens in USD.
        """
        db = get_db()
        pricing_doc = db.model_pricing.find_one({"model_id": model_id})
        if pricing_doc:
            return {
                "input_price_per_1m": float(pricing_doc.get("input_price_per_1m", 1.0)),
                "output_price_per_1m": float(pricing_doc.get("output_price_per_1m", 1.0))
            }

        # Fallback to defaults
        for p in get_default_pricing_profiles():
            if p["model_id"] == model_id:
                return {
                    "input_price_per_1m": p["input_price_per_1m"],
                    "output_price_per_1m": p["output_price_per_1m"]
                }

        # Generic default if unlisted
        return {"input_price_per_1m": 0.80, "output_price_per_1m": 0.80}

    def calculate_cost(
        self,
        model_id: str,
        input_tokens: int,
        output_tokens: int
    ) -> float:
        """
        Cost = (Input Tokens × Input Price / 1,000,000) + (Output Tokens × Output Price / 1,000,000)
        """
        pricing = self.get_model_pricing(model_id)
        input_cost = (input_tokens * pricing["input_price_per_1m"]) / 1_000_000.0
        output_cost = (output_tokens * pricing["output_price_per_1m"]) / 1_000_000.0
        total_cost = input_cost + output_cost
        return round(total_cost, 7)

    def calculate_evaluation_costs(
        self,
        target_model_id: str,
        target_input_tokens: int,
        target_output_tokens: int,
        judge_model_id: str,
        judge_input_tokens: int,
        judge_output_tokens: int
    ) -> Dict[str, float]:
        target_cost = self.calculate_cost(target_model_id, target_input_tokens, target_output_tokens)
        judge_cost = self.calculate_cost(judge_model_id, judge_input_tokens, judge_output_tokens)
        total_cost = round(target_cost + judge_cost, 7)
        return {
            "target_cost_usd": target_cost,
            "judge_cost_usd": judge_cost,
            "total_cost_usd": total_cost
        }


cost_calculator = CostCalculatorService()
