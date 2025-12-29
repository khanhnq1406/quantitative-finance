import { Module } from '@nestjs/common';
import { MptController } from './mpt.controller';
import { MptService } from './mpt.service';
import { CoinMarketCapBtcDominanceProvider } from './providers/coinmarketcap.provider';

@Module({
  imports: [],
  controllers: [MptController],
  providers: [MptService, CoinMarketCapBtcDominanceProvider],
  exports: [CoinMarketCapBtcDominanceProvider],
})
export class MptModule {}
