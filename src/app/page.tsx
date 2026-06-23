import Link from "next/link";

export default function Landing() {
  return (
    <main>
      <h1>Veil Studio</h1>
      <nav>
        <Link href="/studio">Creator Studio</Link>
        <Link href="/admin">Admin Console</Link>
        <Link href="/account">Account</Link>
      </nav>
    </main>
  );
}
