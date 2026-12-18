import { Body, Controller, Post, Get, Param, Delete, Inject } from '@nestjs/common';
import { ApiTags, ApiBody } from '@nestjs/swagger';
import { z } from 'zod';
import { DownloadsService } from './downloads.service.js';
import { ZodValidationPipe } from '../zod-validation.pipe.js';

const magnetSchema = z.object({
  magnet: z.string(),
  libraryId: z.string().min(1),
  category: z.string().optional(),
});

const fromSearchSchema = z
  .object({
    indexerKey: z.string(),
    libraryId: z.string().min(1),
    id: z.string().optional(),
    link: z.string().optional(),
    category: z.string().optional(),
  })
  .refine((d) => d.id || d.link, { message: 'id or link required' });

const clientSchema = z.object({
  baseUrl: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  category: z.string().optional(),
});

@ApiTags('downloads')
@Controller('downloads')
export class DownloadsController {
  constructor(
    @Inject(DownloadsService) private readonly service: DownloadsService,
  ) {}

  @Post('magnet')
  @ApiBody({ schema: { properties: { libraryId: { type: 'string' }, magnet: { type: 'string' }, category: { type: 'string', nullable: true } } } })
  addMagnet(
    @Body(new ZodValidationPipe(magnetSchema))
    body: { libraryId: string; magnet: string; category?: string },
  ) {
    return this.service.addMagnet(body.magnet, body.libraryId, body.category);
  }

  @Post('from-search')
  @ApiBody({
    schema: {
      properties: {
        libraryId: { type: 'string' },
        indexerKey: { type: 'string' },
        id: { type: 'string', nullable: true },
        link: { type: 'string', nullable: true },
        category: { type: 'string', nullable: true },
      },
    },
  })
  addFromSearch(
    @Body(new ZodValidationPipe(fromSearchSchema))
    body: {
      libraryId: string;
      indexerKey: string;
      id?: string;
      link?: string;
      category?: string;
    },
  ) {
    return this.service.addFromSearch(body);
  }

  @Post(':id/destination')
  @ApiBody({ schema: { type: 'object', required: ['libraryId'], properties: { libraryId: { type: 'string' } } } })
  setDestination(@Param('id') id: string, @Body(new ZodValidationPipe(z.object({ libraryId: z.string().min(1) }))) body: { libraryId: string }) {
    return this.service.setDestination(id, body.libraryId);
  }

  @Get()
  list() {
    return this.service.list();
  }

  @Post('test')
  @ApiBody({
    schema: {
      properties: {
        baseUrl: { type: 'string', nullable: true },
        username: { type: 'string', nullable: true },
        password: { type: 'string', nullable: true },
        category: { type: 'string', nullable: true },
      },
    },
  })
  test(@Body(new ZodValidationPipe(clientSchema)) body: any) {
    return this.service.test(body);
  }

  @Post(':id/pause')
  pause(@Param('id') id: string) {
    return this.service.pause(id);
  }

  @Post(':id/resume')
  resume(@Param('id') id: string) {
    return this.service.resume(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
