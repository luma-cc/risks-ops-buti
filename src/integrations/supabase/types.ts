export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      cotas_extratos: {
        Row: {
          arquivo: string
          cnpj: string
          data: string
          hash: string
          id: string
          importado_em: string
          linhas: Json
          pasta: string
          referencia: string
        }
        Insert: {
          arquivo: string
          cnpj: string
          data: string
          hash: string
          id?: string
          importado_em?: string
          linhas: Json
          pasta: string
          referencia: string
        }
        Update: {
          arquivo?: string
          cnpj?: string
          data?: string
          hash?: string
          id?: string
          importado_em?: string
          linhas?: Json
          pasta?: string
          referencia?: string
        }
        Relationships: []
      }
      cotas_hist: {
        Row: {
          captacao: number | null
          cod_carteira: string
          cota: number
          data: string
          origem: string
          pl: number
          qtd_cotas: number | null
          resgate: number | null
          xml_versao: number | null
        }
        Insert: {
          captacao?: number | null
          cod_carteira: string
          cota: number
          data: string
          origem: string
          pl: number
          qtd_cotas?: number | null
          resgate?: number | null
          xml_versao?: number | null
        }
        Update: {
          captacao?: number | null
          cod_carteira?: string
          cota?: number
          data?: string
          origem?: string
          pl?: number
          qtd_cotas?: number | null
          resgate?: number | null
          xml_versao?: number | null
        }
        Relationships: []
      }
      cotas_hist_conferencias: {
        Row: {
          cod_carteira: string
          data: string
          diferenca_cota: number
          diferenca_pl: number
          diferenca_qtd_cotas: number | null
          divergente: boolean
          xml_versao: number
        }
        Insert: {
          cod_carteira: string
          data: string
          diferenca_cota: number
          diferenca_pl: number
          diferenca_qtd_cotas?: number | null
          divergente: boolean
          xml_versao: number
        }
        Update: {
          cod_carteira?: string
          data?: string
          diferenca_cota?: number
          diferenca_pl?: number
          diferenca_qtd_cotas?: number | null
          divergente?: boolean
          xml_versao?: number
        }
        Relationships: []
      }
      cotas_hist_excel: {
        Row: {
          captacao: number | null
          cod_carteira: string
          cota: number
          data: string
          pl: number
          qtd_cotas: number | null
          resgate: number | null
        }
        Insert: {
          captacao?: number | null
          cod_carteira: string
          cota: number
          data: string
          pl: number
          qtd_cotas?: number | null
          resgate?: number | null
        }
        Update: {
          captacao?: number | null
          cod_carteira?: string
          cota?: number
          data?: string
          pl?: number
          qtd_cotas?: number | null
          resgate?: number | null
        }
        Relationships: []
      }
      cotas_sincronizacoes: {
        Row: {
          data: string
          estado: string
          resultados: Json
          ultima_em: string
        }
        Insert: {
          data: string
          estado: string
          resultados?: Json
          ultima_em?: string
        }
        Update: {
          data?: string
          estado?: string
          resultados?: Json
          ultima_em?: string
        }
        Relationships: []
      }
      cotas_usuarios: {
        Row: {
          ativo: boolean
          created_at: string
          email: string
          id: string
          nome: string
          papel: Database["public"]["Enums"]["cotas_papel"]
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          email: string
          id?: string
          nome: string
          papel?: Database["public"]["Enums"]["cotas_papel"]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string
          id?: string
          nome?: string
          papel?: Database["public"]["Enums"]["cotas_papel"]
          updated_at?: string
        }
        Relationships: []
      }
      cotas_versoes: {
        Row: {
          alertas: Json
          cnpj: string
          data: string
          data_pasta: string
          dtposicao: string
          fundo_id: string
          hash: string
          id: string
          importado_em: string
          importado_por: string
          nome: string
          origem: string
          patliq: number
          quantidade: number
          valorativos: number
          valorcota: number
          valorpagar: number
          valorreceber: number
          versao: number
          vlcotasemitir: number
          vlcotasresgatar: number
          xml_path: string
        }
        Insert: {
          alertas?: Json
          cnpj: string
          data: string
          data_pasta: string
          dtposicao: string
          fundo_id: string
          hash: string
          id?: string
          importado_em?: string
          importado_por: string
          nome: string
          origem: string
          patliq: number
          quantidade: number
          valorativos: number
          valorcota: number
          valorpagar: number
          valorreceber: number
          versao: number
          vlcotasemitir: number
          vlcotasresgatar: number
          xml_path: string
        }
        Update: {
          alertas?: Json
          cnpj?: string
          data?: string
          data_pasta?: string
          dtposicao?: string
          fundo_id?: string
          hash?: string
          id?: string
          importado_em?: string
          importado_por?: string
          nome?: string
          origem?: string
          patliq?: number
          quantidade?: number
          valorativos?: number
          valorcota?: number
          valorpagar?: number
          valorreceber?: number
          versao?: number
          vlcotasemitir?: number
          vlcotasresgatar?: number
          xml_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "cotas_versoes_fundo_id_fkey"
            columns: ["fundo_id"]
            isOneToOne: false
            referencedRelation: "fundos"
            referencedColumns: ["id"]
          },
        ]
      }
      feriados: {
        Row: {
          data: string
          feriado: string
        }
        Insert: {
          data: string
          feriado: string
        }
        Update: {
          data?: string
          feriado?: string
        }
        Relationships: []
      }
      fundos: {
        Row: {
          classificacao_cvm: string
          cnpj: string
          cod_arquivo: string
          cod_carteira: string
          esperado_diario: boolean
          excl: boolean
          id: string
          visao_butia: string
        }
        Insert: {
          classificacao_cvm: string
          cnpj: string
          cod_arquivo?: string
          cod_carteira: string
          esperado_diario?: boolean
          excl?: boolean
          id?: string
          visao_butia: string
        }
        Update: {
          classificacao_cvm?: string
          cnpj?: string
          cod_arquivo?: string
          cod_carteira?: string
          esperado_diario?: boolean
          excl?: boolean
          id?: string
          visao_butia?: string
        }
        Relationships: []
      }
      indices: {
        Row: {
          cdi: number | null
          data: string
          ibovespa: number | null
          ida_ipca_infra: number | null
          ima_b_5: number | null
          ima_geral: number | null
          ipca: number | null
        }
        Insert: {
          cdi?: number | null
          data: string
          ibovespa?: number | null
          ida_ipca_infra?: number | null
          ima_b_5?: number | null
          ima_geral?: number | null
          ipca?: number | null
        }
        Update: {
          cdi?: number | null
          data?: string
          ibovespa?: number | null
          ida_ipca_infra?: number | null
          ima_b_5?: number | null
          ima_geral?: number | null
          ipca?: number | null
        }
        Relationships: []
      }
      termos_correcoes_data: {
        Row: {
          campo: string
          chave: string
          corrigido_em: string
          corrigido_por: string
          id: string
          origem: string
          valor_corrigido: string
          valor_original: string
        }
        Insert: {
          campo: string
          chave: string
          corrigido_em?: string
          corrigido_por?: string
          id?: string
          origem: string
          valor_corrigido: string
          valor_original: string
        }
        Update: {
          campo?: string
          chave?: string
          corrigido_em?: string
          corrigido_por?: string
          id?: string
          origem?: string
          valor_corrigido?: string
          valor_original?: string
        }
        Relationships: []
      }
      termos_envio_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          destinatarios: string[]
          id: boolean
          ultimo_fim_manual: string | null
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string
          destinatarios?: string[]
          id?: boolean
          ultimo_fim_manual?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          destinatarios?: string[]
          id?: boolean
          ultimo_fim_manual?: string | null
        }
        Relationships: []
      }
      termos_envio_exclusoes: {
        Row: {
          chave: string
          excluido_em: string
          excluido_por: string
          id: string
          motivo: string
        }
        Insert: {
          chave: string
          excluido_em?: string
          excluido_por?: string
          id?: string
          motivo: string
        }
        Update: {
          chave?: string
          excluido_em?: string
          excluido_por?: string
          id?: string
          motivo?: string
        }
        Relationships: []
      }
      termos_genial_lotes: {
        Row: {
          chaves: string[]
          corrige_lote_id: string | null
          eventos: Json
          fim: string
          id: string
          inicio: string
          marcado_em: string
          marcado_por: string
          tipo: string
        }
        Insert: {
          chaves: string[]
          corrige_lote_id?: string | null
          eventos: Json
          fim: string
          id?: string
          inicio: string
          marcado_em?: string
          marcado_por?: string
          tipo?: string
        }
        Update: {
          chaves?: string[]
          corrige_lote_id?: string | null
          eventos?: Json
          fim?: string
          id?: string
          inicio?: string
          marcado_em?: string
          marcado_por?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "termos_genial_lotes_corrige_lote_id_fkey"
            columns: ["corrige_lote_id"]
            isOneToOne: false
            referencedRelation: "termos_genial_lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      termos_genial_uploads: {
        Row: {
          arquivo: string
          caminho: string
          data_devolucao: string
          enviado_em: string
          enviado_por: string
          hash: string
          id: string
          linhas: Json
          salvo_em: string | null
          selic: Json
        }
        Insert: {
          arquivo: string
          caminho: string
          data_devolucao: string
          enviado_em?: string
          enviado_por?: string
          hash: string
          id?: string
          linhas: Json
          salvo_em?: string | null
          selic: Json
        }
        Update: {
          arquivo?: string
          caminho?: string
          data_devolucao?: string
          enviado_em?: string
          enviado_por?: string
          hash?: string
          id?: string
          linhas?: Json
          salvo_em?: string | null
          selic?: Json
        }
        Relationships: []
      }
      termos_snapshots: {
        Row: {
          arquivo: string
          data: string
          enviado_em: string
          enviado_por: string
          hash: string
          id: string
          linhas: Json
        }
        Insert: {
          arquivo: string
          data: string
          enviado_em?: string
          enviado_por?: string
          hash: string
          id?: string
          linhas: Json
        }
        Update: {
          arquivo?: string
          data?: string
          enviado_em?: string
          enviado_por?: string
          hash?: string
          id?: string
          linhas?: Json
        }
        Relationships: []
      }
    }
    Views: {
      cotas_hist_consulta: {
        Row: {
          captacao: number | null
          cod_carteira: string | null
          cota: number | null
          data: string | null
          delta_cota: number | null
          diferenca_cota: number | null
          diferenca_pl: number | null
          diferenca_qtd_cotas: number | null
          divergente: boolean | null
          excel_cota: number | null
          excel_pl: number | null
          excel_qtd_cotas: number | null
          origem: string | null
          pl: number | null
          qtd_cotas: number | null
          resgate: number | null
          visao_butia: string | null
          xml_versao: number | null
        }
        Relationships: []
      }
      cotas_serie: {
        Row: {
          alertas: Json | null
          cnpj: string | null
          data: string | null
          data_pasta: string | null
          dtposicao: string | null
          fundo_id: string | null
          hash: string | null
          id: string | null
          importado_em: string | null
          importado_por: string | null
          nome: string | null
          origem: string | null
          patliq: number | null
          quantidade: number | null
          valorativos: number | null
          valorcota: number | null
          valorpagar: number | null
          valorreceber: number | null
          versao: number | null
          vlcotasemitir: number | null
          vlcotasresgatar: number | null
          xml_path: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotas_versoes_fundo_id_fkey"
            columns: ["fundo_id"]
            isOneToOne: false
            referencedRelation: "fundos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      cotas_admin: { Args: never; Returns: boolean }
      cotas_autorizado: { Args: never; Returns: boolean }
      cotas_hist_fundos: {
        Args: never
        Returns: {
          ativo: boolean
          cnpj: string
          cod_carteira: string
          visao_butia: string
        }[]
      }
      cotas_meu_papel: {
        Args: never
        Returns: Database["public"]["Enums"]["cotas_papel"]
      }
      cotas_registrar: {
        Args: {
          p_alertas: Json
          p_cab: Json
          p_data: string
          p_fundo: string
          p_hash: string
          p_origem: string
          p_pasta: string
          p_path: string
        }
        Returns: Json
      }
    }
    Enums: {
      cotas_papel: "admin" | "operador" | "leitor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      cotas_papel: ["admin", "operador", "leitor"],
    },
  },
} as const
