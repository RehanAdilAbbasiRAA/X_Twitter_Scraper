from fastapi import HTTPException, Request

from app.services.report_service import ReportRequest, ReportService


class ReportController:
    def __init__(self, settings, service: ReportService):
        self.s = settings
        self.service = service

    async def build(self, req: ReportRequest) -> dict:
        limit = int(self.s.scrape["max_users_per_request"])
        if len(req.handles) < 2:
            raise HTTPException(422, "Pick at least 2 handles to compare.")
        if len(req.handles) > limit:
            raise HTTPException(422, f"max {limit} handles per report")
        return await self.service.build(req)


def get_report_controller(request: Request) -> ReportController:
    return request.app.state.report_controller
