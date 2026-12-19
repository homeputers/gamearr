import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MatchController } from './match.controller.js';
import { MatchService } from './match.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [MatchController],
  providers: [MatchService],
})
export class MatchModule {}
