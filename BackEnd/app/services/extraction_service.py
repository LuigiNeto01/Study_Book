from __future__ import annotations

from pathlib import Path

from docx import Document
from pypdf import PdfReader

from app.utils.text import normalize_text


class ExtractionError(Exception):
    pass


class ExtractionService:
    SUPPORTED = {"pdf", "txt", "md", "docx"}

    def extract(self, path: str | Path, extension: str) -> str:
        ext = extension.lower().lstrip(".")
        if ext not in self.SUPPORTED:
            raise ExtractionError(f"Extensao nao suportada: {ext}")

        path = Path(path)
        if not path.is_file():
            raise ExtractionError(f"Arquivo nao encontrado: {path}")

        try:
            if ext == "pdf":
                text = self._extract_pdf(path)
            elif ext == "docx":
                text = self._extract_docx(path)
            else:  # txt or md
                text = self._extract_plain(path)
        except ExtractionError:
            raise
        except Exception as exc:
            raise ExtractionError(f"Falha ao extrair texto ({ext}): {exc}") from exc

        normalized = normalize_text(text)
        if not normalized:
            raise ExtractionError("Arquivo nao contem texto extraivel")
        return normalized

    @staticmethod
    def _extract_pdf(path: Path) -> str:
        reader = PdfReader(str(path))
        parts: list[str] = []
        for page in reader.pages:
            try:
                parts.append(page.extract_text() or "")
            except Exception:
                continue
        return "\n\n".join(parts)

    @staticmethod
    def _extract_docx(path: Path) -> str:
        doc = Document(str(path))
        return "\n".join(p.text for p in doc.paragraphs)

    @staticmethod
    def _extract_plain(path: Path) -> str:
        return path.read_text(encoding="utf-8", errors="replace")
