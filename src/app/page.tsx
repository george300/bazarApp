import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// Raíz: deriva según el rol de la sesión (un solo dominio para todos).
export default async function HomePage() {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (session.user.role === "SUPERADMIN") redirect("/admin");
  redirect("/app");
}
