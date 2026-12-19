import { Navigate } from 'react-router';

/** The sidebar's "Git" entry: opens the Git and GitHub module (m50) until the academy page of round 4 exists. */
export default function GitEntry() {
  return <Navigate to="/path/m50" replace />;
}
