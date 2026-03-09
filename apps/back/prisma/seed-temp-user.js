const { PrismaClient, UserRole } = require("@prisma/client");
const bcrypt = require("bcrypt");

const prisma = new PrismaClient();

const TEMP_USER = {
  email: "joralmopro@gmail.com",
  password: "JoralmoPro",
  fullName: "Joralmo Pro",
  organizationName: "Evalio Local",
  organizationSlug: "evalio-local",
};

async function main() {
  const passwordHash = await bcrypt.hash(TEMP_USER.password, 12);

  const organization = await prisma.organization.upsert({
    where: {
      slug: TEMP_USER.organizationSlug,
    },
    update: {
      name: TEMP_USER.organizationName,
    },
    create: {
      name: TEMP_USER.organizationName,
      slug: TEMP_USER.organizationSlug,
    },
  });

  const existingUser = await prisma.user.findUnique({
    where: {
      email: TEMP_USER.email,
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  });

  const user = existingUser
    ? await prisma.user.update({
        where: {
          email: TEMP_USER.email,
        },
        data: {
          fullName: TEMP_USER.fullName,
          passwordHash,
          role: UserRole.OWNER,
          isActive: true,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      })
    : await prisma.user.create({
        data: {
          email: TEMP_USER.email,
          fullName: TEMP_USER.fullName,
          passwordHash,
          role: UserRole.OWNER,
          isActive: true,
          organizationId: organization.id,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      });

  const action = existingUser ? "updated" : "created";

  console.log("");
  console.log(`[evalio] Temporary user ${action} successfully.`);
  console.log(`[evalio] Email: ${user.email}`);
  console.log(`[evalio] Password: ${TEMP_USER.password}`);
  console.log(
    `[evalio] Organization: ${user.organization.name} (${user.organization.slug})`,
  );
  console.log("");
}

main()
  .catch((error) => {
    console.error("[evalio] Failed to seed temporary user.");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
