import {
  Body,
  Controller,
  Delete,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
import { RedisService } from '../../infra/redis/redis.module';

class CreateVariantDto {
  @IsString()
  productId!: string;

  @IsString()
  sku!: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsString()
  colorHex?: string;

  @IsInt()
  @Min(100)
  mrpPaise!: number;

  @IsInt()
  @Min(100)
  pricePaise!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  costPricePaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  initialStock?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class VariantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queueService: QueueService,
  ) {}

  async create(dto: CreateVariantDto) {
    const variant = await this.prisma.$transaction(async (tx) => {
      const created = await tx.productVariant.create({
        data: {
          productId: dto.productId,
          sku: dto.sku,
          title: dto.title,
          size: dto.size,
          color: dto.color,
          colorHex: dto.colorHex,
          mrpPaise: dto.mrpPaise,
          pricePaise: dto.pricePaise,
          costPricePaise: dto.costPricePaise ?? 0,
          isActive: dto.isActive ?? true,
        },
      });
      await tx.inventory.create({
        data: {
          variantId: created.id,
          quantityOnHand: dto.initialStock ?? 0,
        },
      });
      return created;
    });

    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(dto.productId);
    return variant;
  }

  async update(id: string, dto: Partial<CreateVariantDto>) {
    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: {
        sku: dto.sku,
        title: dto.title,
        size: dto.size,
        color: dto.color,
        colorHex: dto.colorHex,
        mrpPaise: dto.mrpPaise,
        pricePaise: dto.pricePaise,
        costPricePaise: dto.costPricePaise,
        isActive: dto.isActive,
      },
    });
    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(updated.productId);
    return updated;
  }

  async remove(id: string) {
    const v = await this.prisma.productVariant.update({
      where: { id },
      data: { isActive: false },
    });
    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(v.productId);
    return { deactivated: true };
  }
}

@ApiTags('Admin Variants')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
@Controller('admin/variants')
export class VariantsController {
  constructor(private readonly variantsService: VariantsService) {}

  @Post()
  create(@Body() dto: CreateVariantDto) {
    return this.variantsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<CreateVariantDto>) {
    return this.variantsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.variantsService.remove(id);
  }
}

@Module({
  controllers: [VariantsController],
  providers: [VariantsService],
  exports: [VariantsService],
})
export class VariantsModule {}
