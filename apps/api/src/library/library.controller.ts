import { Body, Controller, Get, Param, Post, HttpCode, Inject, Put, Delete } from '@nestjs/common';
import { ApiAcceptedResponse } from '@nestjs/swagger';
import { LibraryService } from './library.service.js';

@Controller('libraries')
export class LibraryController {
  constructor(@Inject(LibraryService) private readonly service: LibraryService) {}

  @Post()
  create(
    @Body()
    body: { path: string; platformId: string; autoOrganizeOnImport?: boolean },
  ) {
    return this.service.create(body);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body()
    body: { path?: string; platformId?: string; autoOrganizeOnImport?: boolean },
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Post(':id/scan')
  @HttpCode(202)
  @ApiAcceptedResponse({ schema: { type: 'object', required: ['status', 'jobId'], properties: {
    status: { type: 'string', enum: ['queued'] }, jobId: { type: 'string' },
  } } })
  scan(@Param('id') id: string) {
    return this.service.scan(id);
  }
}
