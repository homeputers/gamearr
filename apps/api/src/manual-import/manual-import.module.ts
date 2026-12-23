import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ManualImportController } from './manual-import.controller.js';
import { ManualImportService } from './manual-import.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ManualImportController],
  providers: [ManualImportService],
})
export class ManualImportModule {}