/* ============================================================================
   CONFIGURAÇÃO DO SISTEMA DE RIFAS - TREMEMBÉ BIG VALLEY
   Preencha SUPABASE_URL e SUPABASE_ANON_KEY com as chaves do seu projeto em
   https://supabase.com/dashboard -> Project Settings -> API.
   Enquanto estiver vazio, o sistema funciona em modo demonstração local
   (salvo apenas no navegador atual) para você testar tudo imediatamente.
   ============================================================================ */

window.BIG_VALLEY_RIFA_CONFIG = {
  // Cole aqui a URL do seu projeto Supabase (ex.: "https://abcdefghijk.supabase.co")
  SUPABASE_URL: "",

  // Cole aqui a chave pública "anon / publishable" do seu projeto Supabase
  SUPABASE_ANON_KEY: "",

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
