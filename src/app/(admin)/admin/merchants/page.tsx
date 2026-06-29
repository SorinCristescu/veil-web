import Link from "next/link";
import { listPendingMerchants } from "@/server/merchants/admin";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { DashCard, PageHead } from "@/components/dashboard/widgets";

export default async function AdminMerchantsPage() {
  const rows = await listPendingMerchants();
  return (
    <>
      <PageHead eyebrow="Admin" title="Merchant review" subtitle={`${rows.length} awaiting approval`} />
      <DashCard title="Pending merchants" padded={false}>
        <Table>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/admin/merchants/${r.id}`} className="font-serif text-heading hover:text-primary">
                    {r.legalName ?? "Unnamed business"}
                  </Link>
                  <div className="text-xs text-muted-foreground">{r.contactEmail} · {r.venueCount} venue(s) · submitted {new Date(r.submittedAt).toLocaleDateString("en-GB")}</div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow><TableCell className="text-sm text-muted-foreground">Queue is empty.</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </DashCard>
    </>
  );
}
