from fastapi import APIRouter
from app.api.routes.health import router as health_router
from app.api.routes.agents import router as agents_router
from app.api.routes.tools import router as tools_router, version_tools_router
from app.api.routes.scenarios import router as scenarios_router
from app.api.routes.evaluations import router as evaluations_router
from app.api.routes.executions import router as executions_router
from app.api.routes.dashboard import router as dashboard_router

api_router = APIRouter()

api_router.include_router(health_router)
api_router.include_router(agents_router)
api_router.include_router(tools_router)
api_router.include_router(version_tools_router)
api_router.include_router(scenarios_router)
api_router.include_router(evaluations_router)
api_router.include_router(executions_router)
api_router.include_router(dashboard_router)
