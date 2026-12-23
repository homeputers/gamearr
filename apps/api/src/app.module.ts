import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { LibraryModule } from './library/library.module.js';
import { MetadataModule } from './metadata/metadata.module.js';
import { MatchModule } from './match/match.module.js';
import { ImportsModule } from './imports/imports.module.js';
import { DownloadsModule } from './downloads/downloads.module.js';
import { ExportsModule } from './exports/exports.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { GameModule } from './game/game.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { SupportModule } from './support/support.module.js';
import { SearchModule } from './search/search.module.js';
import { OrganizeModule } from './organize/organize.module.js';
import { IndexersModule } from './indexers/indexers.module.js';
import { ManualImportModule } from './manual-import/manual-import.module.js';
import { ArtifactsModule } from './artifacts/artifacts.module.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    HealthModule,
    LibraryModule,
    MetadataModule,
    MatchModule,
    ImportsModule,
    DownloadsModule,
    ExportsModule,
    PlatformModule,
    GameModule,
    SettingsModule,
    ProvidersModule,
    MetricsModule,
    SupportModule,
    SearchModule,
    OrganizeModule,
    IndexersModule,
    ManualImportModule,
    ArtifactsModule,
  ],
})
export class AppModule {}
