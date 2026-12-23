import { Controller, Get, Inject, Param, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ArtifactsService } from './artifacts.service.js';

@Controller('artifacts')
export class ArtifactsController {
  constructor(@Inject(ArtifactsService) private readonly service: ArtifactsService) {}

  @Get(':id/rom')
  async rom(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const { stream, size, contentType, filename } = await this.service.getRom(id);
    res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/"/g, '')}"`);
    return new StreamableFile(stream, { type: contentType, length: size });
  }
}