import { Body, Controller, Get, Post } from '@nestjs/common';
import { MptService } from './mpt.service';
import { DcaAllocationRequest } from './mpt.dto';

@Controller('mpt')
export class MptController {
  constructor(private readonly mptService: MptService) {}

  @Get()
  getHello(): string {
    return this.mptService.getHello();
  }

  @Post('dca')
  getDcaAllocation(@Body() req: DcaAllocationRequest) {
    const {
      assets,
      currentAssets,
      monthlyDca,
      useBtcDominance,
      cashWeight,
      currentBtcDominance,
    } = req;
    return this.mptService.getDcaAllocation(
      assets,
      currentAssets,
      monthlyDca,
      useBtcDominance,
      cashWeight,
      currentBtcDominance,
    );
  }
}
