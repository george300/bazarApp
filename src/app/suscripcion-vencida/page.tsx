import { LogoutButton } from "@/components/layout/logout-button";

export default function SuscripcionVencidaPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-bold">Suscripción vencida</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          La cuota mensual de este bazar no está cubierta, por eso el acceso
          está deshabilitado. Cuando el administrador de la plataforma registre
          el abono, el acceso se habilita de nuevo automáticamente.
        </p>
        <div className="mt-4 flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
