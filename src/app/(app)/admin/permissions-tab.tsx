import { RULE_ROLE_LABELS } from "@/lib/labels";
import type { AdminData } from "./types";

// Read-only view of the permission table, so future ambassadors can see who
// may do what. Changing a rule is a new migration (see README).
export function PermissionsTab({ data }: { data: AdminData }) {
  const { actions, rules } = data;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Kampüs Elçisi her şeyi onaysız yapar. Aşağıdaki tablo diğer rollerin yetkilerini
        gösterir. Komite rolleri sadece kendi komitelerinde geçerlidir.
      </p>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">İşlem</th>
              <th className="px-4 py-2 font-medium">Kimler yapabilir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {actions.map((a) => {
              const forAction = rules.filter((r) => r.action === a.action);
              return (
                <tr key={a.action}>
                  <td className="px-4 py-2">
                    {a.description}
                    <span className="block font-mono text-xs text-slate-400">{a.action}</span>
                  </td>
                  <td className="px-4 py-2">
                    {forAction.length === 0 ? (
                      <span className="text-slate-500">Sadece elçi</span>
                    ) : (
                      forAction.map((r) => (
                        <span key={r.role} className="mr-2 inline-block">
                          {RULE_ROLE_LABELS[r.role] ?? r.role}
                          {r.needs_approval && <span className="text-xs text-amber-700"> (onaylı)</span>}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
