import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MptModule } from './modern-portfolio-theory/mpt.module';

@Module({
  imports: [MptModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
