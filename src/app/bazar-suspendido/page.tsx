import { LogoutButton } from "@/components/layout/logout-button";

export default function BazarSuspendidoPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-bold">Bazar suspendido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu bazar está suspendido en la plataforma y no puede operar. Si crees
          que es un error, comunicate con el administrador de Mi Bazar.
        </p>
        <div className="mt-4 flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
