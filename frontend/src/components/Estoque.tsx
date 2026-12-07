import { useState } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from './FeedbackMessage';
import { CampoQuantidade } from './estoque/CampoQuantidade';
import { FotoProduto } from './estoque/FotoProduto';
import './estoque/FormEstoque.css';
import './EstoqueCadastro.css';

export function Estoque() {
  const [nome, setNome] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [preco, setPreco] = useState('');
  const [quantidade, setQuantidade] = useState(0);
  const [quantidadeMinima, setQuantidadeMinima] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const cadastrarProduto = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (salvando) return;

    setSalvando(true);
    setFeedback({ type: 'loading', text: 'Cadastrando produto...' });
    try {
      await axios.post('/api/itens/', {
        nome: nome.trim(),
        marca: marca.trim() || null,
        modelo: modelo.trim() || null,
        quantidade,
        quantidade_minima: quantidadeMinima,
        foto_url: fotoUrl.trim() || null,
        preco_unitario: preco ? Number(preco) : null,
      });
      setNome('');
      setMarca('');
      setModelo('');
      setFotoUrl('');
      setPreco('');
      setQuantidade(0);
      setQuantidadeMinima(0);
      setFeedback({ type: 'success', text: `Produto “${nome}” cadastrado com sucesso.` });
    } catch (error: any) {
      console.error('Erro ao cadastrar produto:', error);
      setFeedback({
        type: 'error',
        text: error.response?.data?.detail || 'Não foi possível cadastrar o produto. Confira os dados e tente novamente.',
      });
    } finally {
      setSalvando(false);
    }
  };

  const situacao = quantidade < quantidadeMinima
    ? { classe: 'badge-danger', texto: 'Estoque baixo' }
    : quantidade === quantidadeMinima && quantidadeMinima > 0
      ? { classe: 'badge-warning', texto: 'No limite mínimo' }
      : { classe: 'badge-success', texto: 'Estoque normal' };

  return (
    <div className="registration-page">
      <div className="page-introduction">
        <h1>Cadastrar Novo Produto</h1>
        <p>Informe os dados abaixo para adicionar um produto ao estoque.</p>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} flutuante />

      <form onSubmit={cadastrarProduto} className="estoque-form registration-form">
        <div className="estoque-form-campos">
          <section className="estoque-bloco">
            <h2>Identificação</h2>
            <label className="form-field" htmlFor="produto-nome">
              <span>Nome do produto *</span>
              <input
                id="produto-nome"
                type="text"
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
                placeholder="Ex: Teclado sem fio"
                required
                autoFocus
                autoComplete="off"
              />
            </label>

            <div className="estoque-linha">
              <label className="form-field" htmlFor="produto-marca">
                <span>Marca</span>
                <input
                  id="produto-marca"
                  type="text"
                  value={marca}
                  onChange={(evento) => setMarca(evento.target.value)}
                  placeholder="Ex: Logitech, Dell, HP"
                  autoComplete="off"
                />
              </label>

              <label className="form-field" htmlFor="produto-modelo">
                <span>Modelo</span>
                <input
                  id="produto-modelo"
                  type="text"
                  value={modelo}
                  onChange={(evento) => setModelo(evento.target.value)}
                  placeholder="Ex: MX Keys, G15"
                  autoComplete="off"
                />
              </label>
            </div>
          </section>

          <section className="estoque-bloco">
            <h2>Estoque</h2>
            <div className="estoque-linha">
              <CampoQuantidade
                id="produto-quantidade"
                rotulo="Quantidade inicial"
                valor={quantidade}
                onChange={setQuantidade}
                ajuda="Quantas unidades existem agora."
              />
              <CampoQuantidade
                id="produto-minimo"
                rotulo="Quantidade mínima para alerta"
                valor={quantidadeMinima}
                onChange={setQuantidadeMinima}
                ajuda="O sistema avisará quando chegar neste número."
              />
            </div>
            <label className="form-field" htmlFor="produto-preco">
              <span>Preço unitário (R$)</span>
              <input
                id="produto-preco"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={preco}
                onChange={(evento) => setPreco(evento.target.value)}
                placeholder="Ex: 89,90"
              />
              <small>Opcional. Cada compra entregue recalcula a média.</small>
            </label>
          </section>

          <section className="estoque-bloco">
            <h2>Foto</h2>
            <label className="form-field" htmlFor="produto-foto-url">
              <span>Link da imagem na web</span>
              <input
                id="produto-foto-url"
                type="url"
                value={fotoUrl}
                onChange={(evento) => setFotoUrl(evento.target.value)}
                placeholder="https://exemplo.com/imagem-do-produto.jpg"
                autoComplete="off"
              />
              <small>Opcional. Cole o endereço direto de uma imagem; ela aparece na prévia.</small>
            </label>
            {fotoUrl && (
              <button type="button" className="photo-remove-btn" onClick={() => setFotoUrl('')}>
                Remover URL
              </button>
            )}
          </section>
        </div>

        <aside className="estoque-form-lateral estoque-bloco estoque-lateral" aria-label="Prévia do produto">
          <h2>Prévia</h2>
          <FotoProduto url={fotoUrl} nome={nome || 'Produto'} />
          <div>
            <p className="estoque-lateral-nome">{nome.trim() || 'Nome do produto'}</p>
            <p className="estoque-lateral-detalhe">
              {[marca.trim(), modelo.trim()].filter(Boolean).join(' • ') || 'Marca e modelo não informados'}
            </p>
          </div>
          <span className={`badge ${situacao.classe}`}>{situacao.texto}</span>
          <dl className="estoque-numeros">
            <div>
              <dt>Em estoque</dt>
              <dd>{quantidade}</dd>
            </div>
            <div>
              <dt>Estoque mínimo</dt>
              <dd>{quantidadeMinima}</dd>
            </div>
          </dl>
        </aside>

        <div className="estoque-form-acoes">
          <button type="submit" className="btn btn-primary" disabled={salvando}>
            {salvando ? 'Cadastrando...' : 'Cadastrar Produto'}
          </button>
        </div>
      </form>
    </div>
  );
}
