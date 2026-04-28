import os
import pickle
import math
import re
from pathlib import Path


class DataTrainer:
    def __init__(self, data_dir="data"):
        self.data_dir = data_dir
        self.chunks = []

    def read_markdown_files(self):
        md_files = list(Path(self.data_dir).glob("*.md"))
        documents = []
        for md_file in md_files:
            with open(md_file, 'r', encoding='utf-8') as f:
                content = f.read()
            text = re.sub(r'#{1,6}\s*', '', content)
            text = re.sub(r'\*\*(.+?)\*\*', r'\1', text)
            text = re.sub(r'\*(.+?)\*', r'\1', text)
            text = re.sub(r'\[(.+?)\]\(.+?\)', r'\1', text)
            text = re.sub(r'`(.+?)`', r'\1', text)
            text = re.sub(r'\n{3,}', '\n\n', text)
            documents.append({'file': md_file.name, 'content': text.strip(), 'raw': content})
            print(f"  Đọc: {md_file.name}")
        return documents

    def chunk_by_section(self, raw_content, filename):
        """Chia theo section (##) để giữ ngữ cảnh tốt hơn"""
        chunks = []
        sections = re.split(r'\n(?=##+ )', raw_content)
        for section in sections:
            section = section.strip()
            if not section:
                continue
            # Làm sạch markdown
            text = re.sub(r'#{1,6}\s*', '', section)
            text = re.sub(r'\*\*(.+?)\*\*', r'\1', text)
            text = re.sub(r'\*(.+?)\*', r'\1', text)
            text = re.sub(r'\[(.+?)\]\(.+?\)', r'\1', text)
            text = re.sub(r'`(.+?)`', r'\1', text)
            text = re.sub(r'\n{3,}', '\n', text).strip()
            if len(text) > 30:
                # Lấy tiêu đề section làm metadata
                title_match = re.match(r'(.+?)\n', section)
                title = title_match.group(1).strip().lstrip('#').strip() if title_match else ''
                chunks.append({'file': filename, 'text': text, 'title': title})
        return chunks

    def chunk_text(self, text, filename, chunk_size=120, overlap=20):
        """Chia nhỏ hơn nếu section quá dài"""
        words = text.split()
        if len(words) <= chunk_size:
            return [{'file': filename, 'text': text, 'title': ''}]
        chunks = []
        for i in range(0, len(words), chunk_size - overlap):
            chunk = ' '.join(words[i:i + chunk_size])
            if len(chunk.strip()) > 30:
                chunks.append({'file': filename, 'text': chunk, 'title': ''})
        return chunks

    def prepare_data(self):
        documents = self.read_markdown_files()
        for doc in documents:
            sections = self.chunk_by_section(doc['raw'], doc['file'])
            for sec in sections:
                # Nếu section quá dài thì chia nhỏ thêm
                words = sec['text'].split()
                if len(words) > 150:
                    sub_chunks = self.chunk_text(sec['text'], sec['file'])
                    for sc in sub_chunks:
                        sc['title'] = sec['title']
                        self.chunks.append(sc)
                else:
                    self.chunks.append(sec)
        print(f"  Tạo {len(self.chunks)} chunks từ {len(documents)} file")

    def tokenize(self, text):
        return re.findall(r'\w+', text.lower())

    def build_tfidf(self):
        N = len(self.chunks)
        df = {}
        for chunk in self.chunks:
            words = set(self.tokenize(chunk['text']))
            for w in words:
                df[w] = df.get(w, 0) + 1
        idf = {w: math.log((N + 1) / (freq + 1)) + 1 for w, freq in df.items()}
        vocab = sorted(idf.keys())
        vocab_idx = {w: i for i, w in enumerate(vocab)}
        vectors = []
        for chunk in self.chunks:
            words = self.tokenize(chunk['text'])
            tf = {}
            for w in words:
                tf[w] = tf.get(w, 0) + 1
            total = len(words) or 1
            vec = [0.0] * len(vocab)
            for w, cnt in tf.items():
                if w in vocab_idx:
                    vec[vocab_idx[w]] = (cnt / total) * idf[w]
            vectors.append(vec)
        return vocab, idf, vectors

    def save(self, output_dir="models"):
        os.makedirs(output_dir, exist_ok=True)
        vocab, idf, vectors = self.build_tfidf()
        data = {'chunks': self.chunks, 'vocab': vocab, 'idf': idf, 'vectors': vectors}
        with open(f"{output_dir}/model.pkl", 'wb') as f:
            pickle.dump(data, f)
        print(f"  Lưu model vào {output_dir}/model.pkl")

    def train(self):
        print("\n🔄 Bắt đầu training...")
        self.prepare_data()
        self.save()
        print("✅ Hoàn thành training!\n")


if __name__ == "__main__":
    trainer = DataTrainer()
    trainer.train()
