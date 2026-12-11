import { auth } from '@/lib/auth/auth';
import { listFollowedPortals } from '@/lib/portals/list-followed-portals';

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!session) {
    return Response.json(
      { error: 'Sign in required.' },
      { status: 401, headers },
    );
  }

  if (!session.user.emailVerified) {
    return Response.json(
      { error: 'Verify your email first.' },
      { status: 403, headers },
    );
  }

  const portals = await listFollowedPortals(session.user.id);
  return Response.json({ portals }, { headers });
}
