import { Module } from '@nestjs/common';
import { MptController } from './mpt.controller';
import { MptService } from './mpt.service';

@Module({
  imports: [],
  controllers: [MptController],
  providers: [MptService],
})
export class MptModule {}
