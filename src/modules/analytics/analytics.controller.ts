import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AnalyticsService } from './analytics.service';
import { TrackEventDto } from './dto/track-event.dto';

@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Post('analytics/events')
  track(@Body() dto: TrackEventDto) {
    return this.analytics.track(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('analytics.read')
  @Get('admin/analytics/summary')
  summary() {
    return this.analytics.summary();
  }
}
