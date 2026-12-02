import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { exchangeSharepointAuthCode } from "@/lib/sharepoint";

export const runtime = "nodejs";

// GET /api/auth/sharepoint/callback
// Langkah 2 dari alur "hubungkan akun SharePoint saya" — Microsoft
// mengarahkan ke sini setelah pengguna menyetujui izin akses file. Pola ini
// PERSIS sama seperti /api/auth/google-drive/callback untuk Google Drive.
export async function GET(request) {
  const session = await getSessionUser();
  if (!session?.nip) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const errorParam = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  if (errorParam) {
    return htmlResponse(
      `<p>Microsoft menolak permintaan izin: <code>${escapeHtml(errorParam)}</code></p><p>${escapeHtml(errorDescription || "")}</p>`
    );
  }
  if (!code) {
    return htmlResponse("<p>Kode otorisasi tidak ditemukan pada URL ini.</p>");
  }

  try {
    const tokens = await exchangeSharepointAuthCode(code);

    if (!tokens.refresh_token) {
      return htmlResponse(`
        <p>Microsoft tidak mengirim refresh token kali ini. Pastikan scope <code>offline_access</code> sudah benar dan coba ulangi dari <a href="/api/auth/sharepoint/start">/api/auth/sharepoint/start</a>.</p>
      `);
    }

    return htmlResponse(`
      <p><strong>Berhasil terhubung.</strong> Salin nilai di bawah ini, lalu tempelkan sebagai variabel <code>SHAREPOINT_OAUTH_REFRESH_TOKEN</code> di <code>.env.local</code> dan di Environment Variables Vercel, lalu redeploy:</p>
      <pre style="background:#f1f5f9;padding:12px;border-radius:8px;white-space:pre-wrap;word-break:break-all;">${escapeHtml(tokens.refresh_token)}</pre>
      <p>Setelah tersimpan, semua file PPT WR Prokja yang diunggah lewat PARADIGMA akan tercatat sebagai milik akun Microsoft Anda sendiri (bukan akun netral aplikasi).</p>
      <p style="color:#64748b;font-size:14px;">Halaman ini boleh ditutup setelah nilainya disalin.</p>
    `);
  } catch (error) {
    console.error("Gagal menukar kode OAuth SharePoint:", error);
    return htmlResponse(`<p>Gagal menghubungkan akun Microsoft: ${escapeHtml(error.message)}</p>`);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function htmlResponse(bodyHtml) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Hubungkan SharePoint - PARADIGMA</title></head>
    <body style="font-family:system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 16px;color:#1e293b;line-height:1.6">
      <h2>Hubungkan SharePoint</h2>
      ${bodyHtml}
    </body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
