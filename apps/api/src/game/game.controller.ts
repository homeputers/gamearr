import { Controller, Get, Query, Inject, Post, Body, Param } from '@nestjs/common';
import { GameService } from './game.service.js';

@Controller('games')
export class GameController {
  constructor(@Inject(GameService) private readonly service: GameService) {}

  @Get()
  findAll(
    @Query('platform') platform?: string,
    @Query('regions') regions?: string,
    @Query('yearStart') yearStart?: string,
    @Query('yearEnd') yearEnd?: string,
    @Query('q') q?: string,
  ) {
    const platforms = platform ? platform.split(',').filter(Boolean) : undefined;
    const regionList = regions ? regions.split(',').filter(Boolean) : undefined;
    return this.service.findAll({
      platforms,
      regions: regionList,
      yearStart: yearStart ? parseInt(yearStart, 10) : undefined,
      yearEnd: yearEnd ? parseInt(yearEnd, 10) : undefined,
      q,
    });
  }

  @Post('refresh-metadata')
  refreshMetadata(@Body() body: { ids?: string[]; all?: boolean }) {
    return this.service.refreshMetadata(body);
  }

  @Get('duplicates')
  duplicates() {
    return this.service.findDuplicates();
  }

  @Post('duplicates/apply')
  applyDuplicates(@Body() body: { overrides?: Record<string, string>; dryRun?: boolean }) {
    return this.service.applyOneGameOneRom(body.overrides ?? {}, body.dryRun ?? true);
  }

  @Get('metadata/search')
  searchMetadata(@Query('platformId') platformId: string, @Query('q') q: string) {
    return this.service.searchMetadata(platformId, q);
  }

  @Get('possible-matches')
  possibleMatches(@Query('platformId') platformId: string, @Query('title') title: string) {
    return this.service.possibleMatches(platformId, title);
  }

  @Post()
  add(@Body() body: { platformId: string; provider: 'tgdb' | 'rawg' | 'igdb'; providerId: string; title: string; year?: number; coverUrl?: string; description?: string; linkReleaseIds?: string[] }) {
    return this.service.add(body);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
}

