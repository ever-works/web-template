// The health route a Kubernetes deploy probes. The Ever Works k8s plugin (the
// managed "Ever Works" tier and every k8s deploy) sends its startup, readiness
// and liveness probes to GET /api/health; without this route every probe gets
// the 404 page and the pod is restarted forever, never Ready.
//
// Cheap on purpose: no data read and no page render, so a busy or cold server
// still answers within the probe's timeout.
export const dynamic = 'force-static';

export function GET() {
  return Response.json({ status: 'ok' });
}
