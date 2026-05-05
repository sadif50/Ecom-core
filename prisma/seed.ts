import { PrismaClient } from '../src/generated/prisma';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const permissions = [
  'products.read',
  'products.write',
  'inventory.read',
  'inventory.write',
  'orders.read',
  'orders.write',
  'orders.refund',
  'coupons.read',
  'coupons.write',
  'analytics.read',
  'settings.write',
  'users.manage',
];

async function main() {
  for (const key of permissions) {
    const [module, action] = key.split('.');
    await prisma.permission.upsert({
      where: { key },
      create: { key, module, action },
      update: {},
    });
  }

  const ownerRole = await prisma.role.upsert({
    where: { name: 'owner' },
    create: { name: 'owner', description: 'Merchant owner with full store access.', isSystem: true },
    update: {},
  });

  const allPermissions = await prisma.permission.findMany();
  for (const permission of allPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: ownerRole.id,
          permissionId: permission.id,
        },
      },
      create: {
        roleId: ownerRole.id,
        permissionId: permission.id,
      },
      update: {},
    });
  }

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    create: {
      name: 'Store Admin',
      email: 'admin@example.com',
      phone: '01700000000',
      passwordHash: await argon2.hash('ChangeMe123!'),
      roles: {
        create: { roleId: ownerRole.id },
      },
    },
    update: {},
  });

  const warehouse = await prisma.warehouse.upsert({
    where: { code: 'MAIN' },
    create: {
      name: 'Main Warehouse',
      code: 'MAIN',
      isDefault: true,
      address: {
        country: 'Bangladesh',
      },
    },
    update: {},
  });

  await prisma.shippingZone.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Dhaka Metro',
      division: 'Dhaka',
      district: 'Dhaka',
      postalCodes: [],
      methods: {
        create: {
          name: 'Inside Dhaka',
          courierProvider: 'manual',
          price: 80,
          estimatedDays: '1-2',
        },
      },
    },
    update: {},
  });

  console.log({
    admin: admin.email,
    defaultPassword: 'ChangeMe123!',
    warehouse: warehouse.code,
  });
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
