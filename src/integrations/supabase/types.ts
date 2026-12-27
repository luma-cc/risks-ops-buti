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
      cotas_alerta_limites: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          limite: number
          serie: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string
          limite: number
          serie: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          limite?: number
          serie?: string
        }
        Relationships: []
      }
      cotas_apelidos: {
        Row: {
          alvo: string
          apelido: string
          confirmado_em: string
          confirmado_por: string
          nome: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          alvo: string
          apelido: string
          confirmado_em?: string
          confirmado_por?: string
          nome: string
          tipo: string
        }
        Update: {
          alvo?: string
          apelido?: string
          confirmado_em?: string
          confirmado_por?: string
          nome?: string
          tipo?: string
        }
        Relationships: []
      }
      cotas_extratos: {
        Row: {
          arquivo: string
          cnpj: string
          data: string
          hash: string
          id: string
          importado_em: string
          linhas: NonNullable<Json>
          pasta: string
          referencia: string
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          cnpj: string
          data: string
          hash: string
          id?: string
          importado_em?: string
          linhas: NonNullable<Json>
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
          linhas?: NonNullable<Json>
          pasta?: string
          referencia?: string
        }
        Relationships: []
      }
      cotas_fundos_recarga_stage: {
        Row: {
          dados: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          dados: NonNullable<Json>
        }
        Update: {
          dados?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      cotas_mov_cargas: {
        Row: {
          arquivo: string
          concluido_em: string | null
          estado: string
          id: string
          importado_por: string
          iniciado_em: string
          linhas_previstas: number
          resumo: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          concluido_em?: string | null
          estado?: string
          id?: string
          importado_por: string
          iniciado_em?: string
          linhas_previstas: number
          resumo?: NonNullable<Json>
        }
        Update: {
          arquivo?: string
          concluido_em?: string | null
          estado?: string
          id?: string
          importado_por?: string
          iniciado_em?: string
          linhas_previstas?: number
          resumo?: NonNullable<Json>
        }
        Relationships: []
      }
      cotas_movimentos: {
        Row: {
          base_data: string
          carga_id: string
          categoria: string
          cotas: number | null
          cotista_exclusivo: boolean
          cotista_fundo: string
          data: string
          distribuidor: string
          fluxo_interno: boolean
          fundo: string
          id: number
          n: number
          origem_dado: string
          recursos_casa: boolean
          valor: number
        }
        ComputedFields: never
        Insert: {
          base_data: string
          carga_id: string
          categoria: string
          cotas?: number | null
          cotista_exclusivo: boolean
          cotista_fundo?: string
          data: string
          distribuidor?: string
          fluxo_interno: boolean
          fundo: string
          id?: never
          n?: number
          origem_dado: string
          recursos_casa: boolean
          valor: number
        }
        Update: {
          base_data?: string
          carga_id?: string
          categoria?: string
          cotas?: number | null
          cotista_exclusivo?: boolean
          cotista_fundo?: string
          data?: string
          distribuidor?: string
          fluxo_interno?: boolean
          fundo?: string
          id?: never
          n?: number
          origem_dado?: string
          recursos_casa?: boolean
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cotas_movimentos_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cotas_mov_cargas"
            referencedColumns: ["id"]
          },
        ]
      }
      cotas_mrd_leituras: {
        Row: {
          arquivo: string
          hash: string
          id: string
          lido_em: string
          lido_por: string
          pasta: string
          referencia: string
          resumo: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          hash: string
          id?: string
          lido_em?: string
          lido_por?: string
          pasta: string
          referencia: string
          resumo?: NonNullable<Json>
        }
        Update: {
          arquivo?: string
          hash?: string
          id?: string
          lido_em?: string
          lido_por?: string
          pasta?: string
          referencia?: string
          resumo?: NonNullable<Json>
        }
        Relationships: []
      }
      cotas_referencia: {
        Row: {
          arquivo: string
          cod_carteira: string
          cota: number
          data: string
          referencia: string
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          cod_carteira: string
          cota: number
          data: string
          referencia: string
        }
        Update: {
          arquivo?: string
          cod_carteira?: string
          cota?: number
          data?: string
          referencia?: string
        }
        Relationships: [
          {
            foreignKeyName: "cotas_referencia_cod_carteira_fkey"
            columns: ["cod_carteira"]
            isOneToOne: false
            referencedRelation: "fundos"
            referencedColumns: ["cod_carteira"]
          },
        ]
      }
      cotas_sincronizacoes: {
        Row: {
          data: string
          estado: string
          resultados: NonNullable<Json>
          ultima_em: string
        }
        ComputedFields: never
        Insert: {
          data: string
          estado: string
          resultados?: NonNullable<Json>
          ultima_em?: string
        }
        Update: {
          data?: string
          estado?: string
          resultados?: NonNullable<Json>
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
        ComputedFields: never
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
          alertas: NonNullable<Json>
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
        ComputedFields: never
        Insert: {
          alertas?: NonNullable<Json>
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
          alertas?: NonNullable<Json>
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
        ComputedFields: never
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
          administrador: string
          apelido: string
          atualizado_em: string
          benchmark: string
          classificacao_cvm: string
          cnpj: string
          cnpj_administrador: string
          cod_arquivo: string
          cod_carteira: string
          cod_quantum: string | null
          encerramento: string | null
          esperado_diario: boolean
          excl: boolean
          feeder: boolean
          id: string
          nome: string
          single: boolean
          taxa_adm: number | null
          visao_butia: string
        }
        ComputedFields: never
        Insert: {
          administrador?: string
          apelido?: string
          atualizado_em?: string
          benchmark?: string
          classificacao_cvm: string
          cnpj: string
          cnpj_administrador?: string
          cod_arquivo?: string
          cod_carteira: string
          cod_quantum?: string | null
          encerramento?: string | null
          esperado_diario?: boolean
          excl?: boolean
          feeder?: boolean
          id?: string
          nome?: string
          single?: boolean
          taxa_adm?: number | null
          visao_butia: string
        }
        Update: {
          administrador?: string
          apelido?: string
          atualizado_em?: string
          benchmark?: string
          classificacao_cvm?: string
          cnpj?: string
          cnpj_administrador?: string
          cod_arquivo?: string
          cod_carteira?: string
          cod_quantum?: string | null
          encerramento?: string | null
          esperado_diario?: boolean
          excl?: boolean
          feeder?: boolean
          id?: string
          nome?: string
          single?: boolean
          taxa_adm?: number | null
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
        ComputedFields: never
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
      indices_origem: {
        Row: {
          arquivo: string
          data: string
          referencia: string
          serie: string
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          data: string
          referencia: string
          serie: string
        }
        Update: {
          arquivo?: string
          data?: string
          referencia?: string
          serie?: string
        }
        Relationships: []
      }
      indices_revisoes: {
        Row: {
          arquivo: string
          data: string
          id: string
          pasta: string
          revisado_em: string
          serie: string
          valor_antigo: number
          valor_novo: number
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          data: string
          id?: string
          pasta: string
          revisado_em?: string
          serie: string
          valor_antigo: number
          valor_novo: number
        }
        Update: {
          arquivo?: string
          data?: string
          id?: string
          pasta?: string
          revisado_em?: string
          serie?: string
          valor_antigo?: number
          valor_novo?: number
        }
        Relationships: []
      }
      selic: {
        Row: {
          arquivo: string
          data: string
          referencia: string
          taxa: number
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          data: string
          referencia: string
          taxa: number
        }
        Update: {
          arquivo?: string
          data?: string
          referencia?: string
          taxa?: number
        }
        Relationships: []
      }
      termos_aceites: {
        Row: {
          aceito_em: string
          aceito_por: string
          ate: string | null
          chave: string
          id: string
          lista: string
          observacao: string
        }
        ComputedFields: never
        Insert: {
          aceito_em?: string
          aceito_por?: string
          ate?: string | null
          chave: string
          id?: string
          lista: string
          observacao: string
        }
        Update: {
          aceito_em?: string
          aceito_por?: string
          ate?: string | null
          chave?: string
          id?: string
          lista?: string
          observacao?: string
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
        ComputedFields: never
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
      termos_corretagem_parametros: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          corretora: string
          custo_b3: number
          percentual_divisao: number | null
          rebate: number | null
          rebate_unidade: string | null
          vale_vencimento: boolean | null
          vencimento_confirmado: boolean
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string
          corretora: string
          custo_b3?: number
          percentual_divisao?: number | null
          rebate?: number | null
          rebate_unidade?: string | null
          vale_vencimento?: boolean | null
          vencimento_confirmado?: boolean
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          corretora?: string
          custo_b3?: number
          percentual_divisao?: number | null
          rebate?: number | null
          rebate_unidade?: string | null
          vale_vencimento?: boolean | null
          vencimento_confirmado?: boolean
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
        ComputedFields: never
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
        ComputedFields: never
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
          alteracoes: NonNullable<Json>
          chaves: string[]
          corrige_lote_id: string | null
          eventos: NonNullable<Json>
          fim: string
          id: string
          inicio: string
          marcado_em: string
          marcado_por: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          alteracoes?: NonNullable<Json>
          chaves: string[]
          corrige_lote_id?: string | null
          eventos: NonNullable<Json>
          fim: string
          id?: string
          inicio: string
          marcado_em?: string
          marcado_por?: string
          tipo?: string
        }
        Update: {
          alteracoes?: NonNullable<Json>
          chaves?: string[]
          corrige_lote_id?: string | null
          eventos?: NonNullable<Json>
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
          linhas: NonNullable<Json>
          salvo_em: string | null
          selic: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          caminho: string
          data_devolucao: string
          enviado_em?: string
          enviado_por?: string
          hash: string
          id?: string
          linhas: NonNullable<Json>
          salvo_em?: string | null
          selic: NonNullable<Json>
        }
        Update: {
          arquivo?: string
          caminho?: string
          data_devolucao?: string
          enviado_em?: string
          enviado_por?: string
          hash?: string
          id?: string
          linhas?: NonNullable<Json>
          salvo_em?: string | null
          selic?: NonNullable<Json>
        }
        Relationships: []
      }
      termos_legado_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          data_corte: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string
          data_corte?: string
          id?: boolean
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          data_corte?: string
          id?: boolean
        }
        Relationships: []
      }
      termos_processamentos: {
        Row: {
          conferencia: NonNullable<Json>
          eventos: NonNullable<Json>
          hash: string
          id: string
          primeira_data: string | null
          processado_em: string
          processado_por: string
          snapshots: NonNullable<Json>
          trocas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          conferencia: NonNullable<Json>
          eventos: NonNullable<Json>
          hash: string
          id?: string
          primeira_data?: string | null
          processado_em?: string
          processado_por?: string
          snapshots: NonNullable<Json>
          trocas: NonNullable<Json>
        }
        Update: {
          conferencia?: NonNullable<Json>
          eventos?: NonNullable<Json>
          hash?: string
          id?: string
          primeira_data?: string | null
          processado_em?: string
          processado_por?: string
          snapshots?: NonNullable<Json>
          trocas?: NonNullable<Json>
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
          linhas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          data: string
          enviado_em?: string
          enviado_por?: string
          hash: string
          id?: string
          linhas: NonNullable<Json>
        }
        Update: {
          arquivo?: string
          data?: string
          enviado_em?: string
          enviado_por?: string
          hash?: string
          id?: string
          linhas?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
      cadastro_recarregar: {
        Args: { p_fundos: Json; p_ultima: string }
        Returns: number
      }
      cotas_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      cotas_autorizado: { Args: Record<PropertyKey, never>; Returns: boolean }
      cotas_hist_fundos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          cnpj: string
          cod_carteira: string
          visao_butia: string
        }[]
      }
      cotas_meu_papel: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["cotas_papel"]
      }
      cotas_mov_aum: {
        Args: { p_fim: string; p_gran: string; p_inicio: string }
        Returns: Json
      }
      cotas_mov_concluir: { Args: { p_carga: string }; Returns: Json }
      cotas_mov_iniciar: {
        Args: { p_arquivo: string; p_linhas: number }
        Returns: string
      }
      cotas_mov_lote: {
        Args: { p_carga: string; p_linhas: Json }
        Returns: number
      }
      cotas_mov_opcoes: { Args: Record<PropertyKey, never>; Returns: Json }
      cotas_mov_painel: {
        Args: {
          p_base: string
          p_derivados: boolean
          p_distribuidores: string[]
          p_excluir_casa: boolean
          p_fim: string
          p_fundos: string[]
          p_gran: string
          p_inicio: string
        }
        Returns: Json
      }
      cotas_mrd_registrar: {
        Args: {
          p_arquivo: string
          p_cotas: Json
          p_hash: string
          p_indices: Json
          p_pasta: string
          p_referencia: string
          p_resumo: Json
          p_selic: Json
        }
        Returns: Json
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
