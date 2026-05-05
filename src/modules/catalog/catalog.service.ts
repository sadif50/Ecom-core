import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { toSlug } from '../../common/utils/slug';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts(query: PaginationDto) {
    return this.prisma.product.findMany({
      where: { deletedAt: null, status: 'active' },
      take: query.limit,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      include: {
        variants: { where: { deletedAt: null, isActive: true } },
        category: true,
        brand: true,
      },
    });
  }

  async getProductBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, deletedAt: null },
      include: {
        variants: { where: { deletedAt: null, isActive: true } },
        category: true,
        brand: true,
        reviews: { where: { status: 'approved', deletedAt: null }, take: 10 },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  listCategories() {
    return this.prisma.category.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  createCategory(dto: CreateCategoryDto) {
    return this.prisma.category.create({
      data: {
        name: dto.name,
        slug: dto.slug ?? toSlug(dto.name),
        parentId: dto.parentId,
      },
    });
  }

  createProduct(dto: CreateProductDto) {
    const variants = dto.variants?.length
      ? dto.variants
      : [{ title: 'Default', sku: dto.sku, price: dto.price, optionValues: {} }];

    return this.prisma.product.create({
      data: {
        name: dto.name,
        slug: dto.slug ?? toSlug(dto.name),
        sku: dto.sku,
        categoryId: dto.categoryId,
        brandId: dto.brandId,
        description: dto.description,
        price: dto.price,
        status: 'draft',
        variants: {
          create: variants.map((variant, index) => ({
            title: variant.title,
            sku: variant.sku,
            price: variant.price,
            optionValues: variant.optionValues ?? {},
            isDefault: index === 0,
          })),
        },
      },
      include: { variants: true },
    });
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.slug !== undefined && { slug: dto.slug }),
          ...(dto.name && !dto.slug && { slug: toSlug(dto.name) }),
          ...(dto.sku !== undefined && { sku: dto.sku }),
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
          ...(dto.brandId !== undefined && { brandId: dto.brandId }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.price !== undefined && { price: dto.price }),
          ...(dto.status !== undefined && { status: dto.status as any }),
        },
      });

      if (dto.variants?.length) {
        for (const variant of dto.variants) {
          if (variant.id) {
            await tx.productVariant.update({
              where: { id: variant.id },
              data: {
                ...(variant.title !== undefined && { title: variant.title }),
                ...(variant.sku !== undefined && { sku: variant.sku }),
                ...(variant.price !== undefined && { price: variant.price }),
                ...(variant.optionValues !== undefined && { optionValues: variant.optionValues }),
              },
            });
          } else {
            await tx.productVariant.create({
              data: {
                productId: id,
                title: variant.title ?? 'Variant',
                sku: variant.sku,
                price: variant.price ?? updated.price,
                optionValues: variant.optionValues ?? {},
              },
            });
          }
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: { variants: { where: { deletedAt: null } } },
      });
    });
  }
}
