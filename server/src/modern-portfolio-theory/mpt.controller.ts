import { Body, Controller, Get, Post } from '@nestjs/common';
import { MptService } from './mpt.service';
import { DcaAllocationRequest } from './mpt.dto';

@Controller('modern-portfolio-theory')
export class MptController {
  constructor(private readonly mptService: MptService) {}

  @Get()
  getHello(): string {
    return this.mptService.getHello();
  }

  @Post('dca')
  getDcaAllocation(@Body() req: DcaAllocationRequest) {
    return this.mptService.getDcaAllocation(req.assets);
  }
}
