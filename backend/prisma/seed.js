import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  // Create admin user
  const hashedPassword = await bcrypt.hash('admin123', 12);
  
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@esignature.com' },
    update: {},
    create: {
      email: 'admin@esignature.com',
      password: hashedPassword,
      firstName: 'Admin',
      lastName: 'User',
      role: 'SUPER_ADMIN',
      isEmailVerified: true,
      isActive: true,
    },
  });

  console.log('✅ Admin user created:', adminUser.email);

  // Create test user
  const testUserPassword = await bcrypt.hash('test123', 12);
  
  const testUser = await prisma.user.upsert({
    where: { email: 'test@esignature.com' },
    update: {},
    create: {
      email: 'test@esignature.com',
      password: testUserPassword,
      firstName: 'Test',
      lastName: 'User',
      role: 'USER',
      isEmailVerified: true,
      isActive: true,
    },
  });

  console.log('✅ Test user created:', testUser.email);

  // Create sample audit log
  await prisma.auditLog.create({
    data: {
      action: 'USER_CREATED',
      description: 'Admin user created during database seeding',
      userId: adminUser.id,
      metadata: {
        seedData: true,
        timestamp: new Date().toISOString()
      }
    }
  });

  console.log('✅ Sample audit log created');

  console.log('🎉 Database seeding completed successfully!');
  console.log('\n📝 Login credentials:');
  console.log('Admin: admin@esignature.com / admin123');
  console.log('Test User: test@esignature.com / test123');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });