import { useCallback, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { useFileStore, FileItem } from '@/stores/useFileStore';
import { fileService } from '@/services/fileService';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { UploadCloud, FileText, Trash2, CheckCircle2, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/utils/cn';
import toast from 'react-hot-toast';

function toFileItem(b: any): FileItem {
  return {
    id: String(b.id),
    name: b.original_name,
    type: b.extension ?? b.mime_type,
    size: b.size_bytes,
    uploadDate: b.created_at,
    status: b.status === 'failed' ? 'error' : b.status,
  };
}

export default function Files() {
  const { files, setFiles, addFile, updateFile, removeFile, selectedFiles, toggleSelection } = useFileStore();

  const loadFiles = useCallback(async () => {
    try {
      const list = await fileService.list();
      setFiles(list.map(toFileItem));
    } catch { /* ignore if offline */ }
  }, [setFiles]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const onDrop = useCallback(async (accepted: File[]) => {
    for (const file of accepted) {
      const tempId = `tmp-${Date.now()}-${file.name}`;
      const tempItem: FileItem = {
        id: tempId,
        name: file.name,
        type: file.name.split('.').pop() ?? 'unknown',
        size: file.size,
        uploadDate: new Date().toISOString(),
        status: 'processing',
      };
      addFile(tempItem);

      try {
        const res = await fileService.upload(file, (pct) => {
          updateFile(tempId, { name: `${file.name} (${pct}%)` });
        });
        // Replace temp entry with real one
        removeFile(tempId);
        addFile(toFileItem(res));
        toast.success(`"${file.name}" processado com sucesso!`);
      } catch (err: any) {
        updateFile(tempId, { status: 'error', name: file.name });
        toast.error(err.message ?? `Erro ao enviar "${file.name}".`);
      }
    }
  }, [addFile, updateFile, removeFile]);

  const handleDelete = async (id: string) => {
    try {
      if (!id.startsWith('tmp-')) await fileService.delete(Number(id));
      removeFile(id);
      toast.success('Arquivo removido.');
    } catch (err: any) {
      toast.error(err.message ?? 'Erro ao remover arquivo.');
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/plain': ['.txt'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/markdown': ['.md'],
    },
  });

  const fmtSize = (b: number) => {
    if (!b) return '0 B';
    const k = 1024, sz = ['B', 'KB', 'MB', 'GB'], i = Math.floor(Math.log(b) / Math.log(k));
    return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + sz[i];
  };

  const StatusIcon = ({ status }: { status: string }) => {
    if (status === 'ready')      return <CheckCircle2 size={14} style={{ color: '#22c55e' }} />;
    if (status === 'processing' || status === 'pending')
      return <Clock size={14} className="animate-pulse" style={{ color: '#f59e0b' }} />;
    return <AlertCircle size={14} style={{ color: '#f43f5e' }} />;
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6" style={{ color: 'var(--text-primary)' }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Arquivos de Contexto</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            Faça upload de documentos para a IA usar como base nas respostas.
          </p>
        </div>
        <button onClick={loadFiles}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition-all hover:bg-white/5"
          style={{ color: 'var(--text-muted)', border: '1px solid var(--glass-border)' }}>
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {/* Drop Zone */}
      <div {...getRootProps()}
        className={cn(
          'relative flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-14 text-center transition-all cursor-pointer overflow-hidden',
          isDragActive ? 'border-primary' : 'hover:border-primary/40'
        )}
        style={{
          borderColor: isDragActive ? 'var(--primary)' : 'var(--glass-border)',
          backgroundColor: isDragActive ? 'rgba(124,58,237,0.05)' : 'var(--bg-low)',
        }}>
        <input {...getInputProps()} />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: isDragActive ? 'var(--gradient)' : 'var(--bg-high)' }}>
          <UploadCloud size={24} style={{ color: isDragActive ? '#fff' : 'var(--text-muted)' }} />
        </div>
        <div>
          <p className="font-display font-semibold" style={{ color: 'var(--text-primary)' }}>
            {isDragActive ? 'Solte os arquivos aqui!' : 'Arraste arquivos ou clique para selecionar'}
          </p>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            Suporta PDF, TXT, DOCX e Markdown · até 20 MB
          </p>
        </div>
      </div>

      {/* Files Table */}
      {files.length > 0 && (
        <div className="glass rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-high)', color: 'var(--text-subtle)' }}>
                {['', 'Nome', 'Tamanho', 'Data', 'Status', ''].map((h, i) => (
                  <th key={i} className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider ${i === 5 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
              {files.map((file) => (
                <tr key={file.id} className="transition-colors hover:bg-white/5">
                  <td className="px-4 py-3">
                    <input type="checkbox"
                      checked={selectedFiles.includes(file.id)}
                      onChange={() => toggleSelection(file.id)}
                      disabled={file.status !== 'ready'}
                      className="h-4 w-4 rounded cursor-pointer accent-purple-600"
                      title={file.status !== 'ready' ? 'Aguarde o processamento' : 'Usar como contexto'} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--bg-high)' }}>
                        <FileText size={14} style={{ color: 'var(--primary-light)' }} />
                      </div>
                      <span className="font-medium truncate max-w-[200px]" style={{ color: 'var(--text-primary)' }}>{file.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--text-muted)' }}>{fmtSize(file.size)}</td>
                  <td className="px-4 py-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                    {format(new Date(file.uploadDate), "dd MMM yyyy", { locale: ptBR })}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <StatusIcon status={file.status} />
                      <span className="capitalize text-xs" style={{ color: 'var(--text-muted)' }}>
                        {file.status === 'error' ? 'falhou' : file.status}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleDelete(file.id)}
                      className="rounded-lg p-1.5 transition-all hover:bg-red-500/10"
                      title="Excluir" style={{ color: '#f43f5e' }}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {files.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-center" style={{ color: 'var(--text-subtle)' }}>
          <FileText size={32} />
          <p className="text-sm">Nenhum arquivo ainda. Faça upload acima.</p>
        </div>
      )}
    </div>
  );
}
