/* ============================================================================
   CONFIGURAÇÃO DO SISTEMA DE RIFAS - TREMEMBÉ BIG VALLEY
   Preencha SUPABASE_URL e SUPABASE_ANON_KEY com as chaves do seu projeto em
   https://supabase.com/dashboard -> Project Settings -> API.
   Enquanto estiver vazio, o sistema funciona em modo demonstração local
   (salvo apenas no navegador atual) para você testar tudo imediatamente.
   ============================================================================ */

window.BIG_VALLEY_RIFA_CONFIG = {
  // Projeto Supabase oficial: big-valley-rifas
  SUPABASE_URL: "https://cpfdhhuoiftlzdwfhlyb.supabase.co",

  // Chave pública anon (protegida por Row-Level Security no Postgres)
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNwZmRoaHVvaWZ0bHpkd2ZobHliIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDY2MTksImV4cCI6MjExMjMyMjYxOX0.EETlSKljV_Dm1TK6sx5nvSSKwE4X6HThaQTasVovMGE",

  // Administradores autorizados (a validação definitiva também ocorre no banco via RLS)
  ADMIN_EMAILS: [
    "flavia.ftnb@gmail.com",
    "tremembebigvalley@gmail.com"
  ],

  // Padrões oficiais da rifa
  DEFAULTS: {
    TOTAL_NUMBERS: 100,
    PRICE_PER_NUMBER: 10.00,
    PIX_KEY: "(12) 99175-7869",
    PIX_KEY_EMV: "+5512991757869",
    PIX_HOLDER: "TREMEMBE BIG VALLEY",
    PIX_CITY: "TREMEMBE"
  }
};
