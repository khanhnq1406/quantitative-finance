import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MptModule } from './modern-portfolio-theory/mpt.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    MptModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
