import { Info } from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';

export default function MockDataNotice({
  title = 'Supabase Credentials Not Yet Configured',
  description = 'Displayed sample data is for local UI inspection only. Add your free Supabase URL and anon key to client/.env (and service_role key to server/.env) per docs/DATABASE_SETUP.md to enable live PostgreSQL persistence.',
}) {
  const { isLiveMode } = useNewsroom();

  if (isLiveMode) {
    return null;
  }

  return (
    <div
      role="status"
      className="no-print flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 dark:border-blue-900/70 dark:bg-blue-950/35 dark:text-blue-200"
    >
      <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-blue-800/90 dark:text-blue-300/90">{description}</p>
      </div>
    </div>
  );
}
