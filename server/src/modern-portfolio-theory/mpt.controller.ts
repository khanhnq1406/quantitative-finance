import { Body, Controller, Get, Post } from '@nestjs/common';
import { MptService } from './mpt.service';
import { DcaAllocationRequest } from './mpt.dto';
import { VietnamDcaAllocationRequest } from './vietnam.dto';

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

  @Post('vietnam/dca')
  getVietnamDcaAllocation(@Body() req: VietnamDcaAllocationRequest) {
    const {
      assets,
      currentAssets,
      monthlyDca,
      useVnIndexRegime,
      cashWeight,
      currentVnIndex,
    } = req;
    return this.mptService.getVietnamDcaAllocation(
      assets,
      currentAssets,
      monthlyDca,
      useVnIndexRegime,
      cashWeight,
      currentVnIndex,
    );
  }
}
