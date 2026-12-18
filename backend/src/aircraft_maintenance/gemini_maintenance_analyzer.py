from __future__ import annotations

import base64
import json
import logging
import os
import re
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai

logger = logging.getLogger(__name__)


class AircraftMaintenanceAnalyzer:
    """Analyzes aircraft sensor JSON + PDF manual using the free Gemini API."""

    def __init__(
        self,
        manual_pdf_path: str | Path,
        model_id: str = "gemini-3.5-flash-lite",
        max_output_tokens: int = 8192,
        **_ignored_aws_args: Any,  # Ignores region/AWS key args if passed from app.py
    ) -> None:
        load_dotenv(Path(__file__).resolve().parents[2] / ".env")
        if not os.getenv("GEMINI_API_KEY"):
            raise RuntimeError(
                "GEMINI_API_KEY is missing. Add GEMINI_API_KEY=... to backend/.env"
            )

        self.manual_pdf_path = Path(manual_pdf_path)
        self.model_id = model_id
        self.max_output_tokens = max_output_tokens
        self.client = genai.Client()

    def load_manual(self) -> bytes:
        if not self.manual_pdf_path.exists():
            raise FileNotFoundError(
                f"Maintenance manual not found: {self.manual_pdf_path}"
            )
        logger.info("Loading maintenance manual: %s", self.manual_pdf_path)
        return self.manual_pdf_path.read_bytes()

    def build_prompt(self, engineering_analytics: dict[str, Any]) -> str:
        analytics_str = json.dumps(engineering_analytics, indent=2)
        return (
            "You are a senior aircraft maintenance engineer. "
            "Analyze the engineering analytics JSON strictly against the attached "
            "aircraft maintenance manual PDF. Return ONLY valid JSON (no extra prose) "
            "with these keys:\n"
            "aircraft, model, health_status, risk_level, safe_for_next_flight, "
            "final_flight_decision, overall_summary, threshold_violations, "
            "root_cause, maintenance_actions, inspection_checklist, work_order, "
            "confidence.\n\n"
            "Rules:\n"
            "- Base threshold checks strictly on values documented in the manual PDF.\n"
            "- Cite manual sections/chapters where applicable.\n"
            "- Be conservative on flight safety decisions.\n\n"
            f"Engineering Analytics JSON:\n{analytics_str}"
        )

    @staticmethod
    def _parse_json(text: str) -> dict[str, Any]:
        cleaned = text.strip()
        match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
        if match:
            cleaned = match.group(1)
        return json.loads(cleaned)

    def analyze(self, engineering_analytics: dict[str, Any]) -> dict[str, Any]:
        manual_bytes = self.load_manual()
        prompt = self.build_prompt(engineering_analytics)
        encoded_pdf = base64.b64encode(manual_bytes).decode("utf-8")

        logger.info("Invoking Gemini model: %s", self.model_id)
        interaction = self.client.interactions.create(
            model=self.model_id,
            input=[
                {
                    "type": "document",
                    "data": encoded_pdf,
                    "mime_type": "application/pdf",
                },
                {"type": "text", "text": prompt},
            ],
            generation_config={"max_output_tokens": self.max_output_tokens},
        )

        response_text = interaction.output_text
        if not response_text:
            raise RuntimeError(f"Empty response from Gemini model '{self.model_id}'")
        return self._parse_json(response_text)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    base_dir = Path(__file__).resolve().parents[2]
    manual_path = base_dir / "data" / "AeroTech_ATX200_Maintenance_Manual.pdf"

    sample_engineering_json = {
        "aircraft_id": "AIR-001",
        "latest_flight_cycle": 100,
        "current_record": {
            "Aircraft_ID": "AIR-001",
            "Flight_Cycle": 100,
            "Engine_Temperature": 950,
            "Oil_Pressure": 42,
            "Vibration_Level": 0.85,
        },
        "historical_analysis": [
            {
                "sensor": "Engine_Temperature",
                "latest_value": 950,
                "historical_average": 890,
                "change_percent": 6.74,
                "trend_direction": "INCREASING",
            }
        ],
    }

    analyzer = AircraftMaintenanceAnalyzer(manual_pdf_path=manual_path)
    result = analyzer.analyze(sample_engineering_json)
    print(json.dumps(result, indent=2))