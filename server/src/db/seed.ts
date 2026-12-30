import { prisma } from './prisma.js';

/**
 * First-boot seed: creates the Default profile, its AppState row, and the
 * built-in "Watch Later" custom playlist when no profiles exist yet.
 */
export async function seedDefaultProfile(): Promise<void> {
  const profileCount = await prisma.profile.count();
  if (profileCount > 0) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    const profile = await tx.profile.create({
      data: {
        name: 'Default',
        avatarColor: '#3B82F6',
      },
    });

    await tx.appState.create({
      data: {
        profileId: profile.id,
      },
    });

    await tx.customPlaylist.create({
      data: {
        profileId: profile.id,
        title: 'Watch Later',
        description: 'Saved lectures to watch next.',
        isSystem: true,
      },
    });
  });
}
