import { Link } from "react-router-dom";
import { Card, Button, EmptyState } from "../components/ui/ui";
import { PekaMark } from "../components/ui/PekaMark";
import { Hammer } from "lucide-react";

// Halaman ini menandai modul yang belum dibangun di tahap sekarang
// (akan dilengkapi di iterasi berikutnya: Asesmen AKPD, Kasus, Konseling, dst.)
export function ComingSoon({ title }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <Card className="p-10 max-w-md text-center">
        <div className="flex justify-center mb-5">
          <PekaMark size={48} />
        </div>
        <EmptyState
          icon={Hammer}
          title={title || "Modul ini sedang dibangun"}
          description="Bagian ini akan tersedia di tahap pengembangan berikutnya."
          action={
            <Button as={Link} to="/" variant="outline">
              Kembali ke Dashboard
            </Button>
          }
        />
      </Card>
    </div>
  );
}
