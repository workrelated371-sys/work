import logging
import socket
from typing import Any
import pymongo
import mongomock
from backend.app.core.config import settings

logger = logging.getLogger(__name__)


def is_mongo_port_open(host: str = "127.0.0.1", port: int = 27017, timeout: float = 0.15) -> bool:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(timeout)
            return s.connect_ex((host, port)) == 0
    except Exception:
        return False


class DatabaseManager:
    def __init__(self):
        self.client: Any = None
        self.db: Any = None
        self.is_mock: bool = False

    def connect(self):
        if is_mongo_port_open():
            try:
                real_client = pymongo.MongoClient(
                    settings.MONGODB_URI,
                    serverSelectionTimeoutMS=800,
                    connectTimeoutMS=800
                )
                real_client.admin.command('ping')
                self.client = real_client
                self.db = self.client[settings.DATABASE_NAME]
                self.is_mock = False
                logger.info("Connected to live MongoDB database: %s", settings.DATABASE_NAME)
            except Exception as e:
                logger.warning("MongoDB ping failed (%s). Falling back to embedded MongoDB.", e)
                self.client = mongomock.MongoClient()
                self.db = self.client[settings.DATABASE_NAME]
                self.is_mock = True
        else:
            logger.info("Live MongoDB port 27017 not detected. Initializing embedded in-memory MongoDB.")
            self.client = mongomock.MongoClient()
            self.db = self.client[settings.DATABASE_NAME]
            self.is_mock = True

        self._ensure_indexes()
        self._seed_initial_data()

    def _ensure_indexes(self):
        try:
            self.db.projects.create_index("name", unique=False)
            self.db.model_profiles.create_index("model_id", unique=True)
            self.db.evaluation_runs.create_index("run_id", unique=True)
            self.db.evaluation_runs.create_index("project_id")
            self.db.evaluation_results.create_index("result_id", unique=True)
            self.db.evaluation_results.create_index("run_id")
            self.db.datasets.create_index("dataset_id", unique=True)
            self.db.evaluation_rubrics.create_index("version", unique=True)
            self.db.model_pricing.create_index("model_id", unique=True)
            self.db.custom_metrics.create_index("metric_id", unique=True)
            # Prompt Management & Versioning indexes
            self.db.prompts.create_index("prompt_id", unique=True)
            self.db.prompts.create_index([("tenant_id", 1), ("is_deleted", 1)])
            self.db.prompts.create_index([("tenant_id", 1), ("folder", 1), ("category", 1)])
            self.db.prompt_versions.create_index("version_id", unique=True)
            self.db.prompt_versions.create_index([("prompt_id", 1), ("version_number", 1)], unique=True)
            self.db.prompt_variables.create_index([("prompt_id", 1), ("version_id", 1)])
            # Prompt Evaluation, Guardrails, Optimization & Orchestrator indexes
            self.db.prompt_evaluations.create_index("eval_id", unique=True)
            self.db.prompt_evaluation_results.create_index("eval_result_id", unique=True)
            self.db.prompt_evaluation_results.create_index("eval_id")
            self.db.guardrail_configurations.create_index("config_id", unique=True)
            self.db.guardrail_test_cases.create_index([("tenant_id", 1), ("test_case_id", 1)], unique=True)
            self.db.guardrail_test_runs.create_index("run_id", unique=True)
            self.db.guardrail_test_results.create_index("result_id", unique=True)
            self.db.guardrail_test_results.create_index("run_id")
            self.db.optimization_jobs.create_index("job_id", unique=True)
            self.db.optimization_candidates.create_index("candidate_id", unique=True)
            self.db.optimization_candidates.create_index("job_id")
            self.db.module_execution_history.create_index("execution_id", unique=True)
        except Exception as e:
            logger.warning("Error creating indexes: %s", e)

    def _seed_initial_data(self):
        from backend.app.services.model_registry import get_default_model_profiles
        from backend.app.schemas.rubric import get_default_rubric
        from backend.app.schemas.pricing import get_default_pricing_profiles

        profiles_col = self.db.model_profiles
        if profiles_col.count_documents({}) == 0:
            for p in get_default_model_profiles():
                profiles_col.insert_one(p)
            logger.info("Seeded 5 initial NVIDIA target model profiles.")

        rubrics_col = self.db.evaluation_rubrics
        if rubrics_col.count_documents({}) == 0:
            rubrics_col.insert_one(get_default_rubric())
            logger.info("Seeded default evaluation rubric (v1.0).")

        pricing_col = self.db.model_pricing
        if pricing_col.count_documents({}) == 0:
            for pr in get_default_pricing_profiles():
                pricing_col.insert_one(pr)
            logger.info("Seeded model pricing profiles.")


db_manager = DatabaseManager()

def get_db():
    if db_manager.db is None:
        db_manager.connect()
    return db_manager.db
