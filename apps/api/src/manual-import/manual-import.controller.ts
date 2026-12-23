import { Body, Controller, Post, Inject } from '@nestjs/common';
import { ApiTags, ApiBody, ApiOkResponse } from '@nestjs/swagger';
import { ManualImportService, ManualImportInput } from './manual-import.service.js';

@ApiTags('manual-import')
@Controller('imports/manual')
export class ManualImportController {
  constructor(@Inject(ManualImportService) private readonly service: ManualImportService) {}

  @Post('preview')
  @ApiBody({ schema: { type: 'object', required: ['path'], properties: { path: { type: 'string' } } } })
  @ApiOkResponse({ description: 'Files in the directory with inferred game mappings' })
  preview(@Body() body: { path: string }) {
    return this.service.preview(body.path);
  }

  @Post('import')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            required: ['sourcePath', 'libraryId'],
            properties: {
              sourcePath: { type: 'string' },
              libraryId: { type: 'string' },
              gameId: { type: 'string', nullable: true },
              title: { type: 'string', nullable: true },
              provider: { type: 'string', nullable: true },
              providerId: { type: 'string', nullable: true },
              year: { type: 'number', nullable: true },
              coverUrl: { type: 'string', nullable: true },
              region: { type: 'string', nullable: true },
            },
          },
        },
      },
    },
  })
  @ApiOkResponse({ schema: { type: 'object', required: ['status', 'jobId'], properties: { status: { type: 'string', enum: ['queued'] }, jobId: { type: 'string' } } } })
  import(@Body() body: { items: ManualImportInput[] }) {
    return this.service.import(body.items);
  }
}