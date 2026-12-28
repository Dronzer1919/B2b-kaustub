import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { deleteDocument } from '../api/fn/documents/delete-document';
import { getDocument } from '../api/fn/documents/get-document';
import { listDocuments } from '../api/fn/documents/list-documents';
import { uploadDocument } from '../api/fn/documents/upload-document';
import { DocumentContent, DocumentInput, SupplierDocument } from '../api/models';

export type { SupplierDocument };

/** A manufacturer's own documents. */
@Injectable({ providedIn: 'root' })
export class DocumentStore {
  private readonly http = inject(HttpClient);

  list(id: string): Promise<SupplierDocument[]> {
    return firstValueFrom(listDocuments(this.http, '', { id }).pipe(map((r) => r.body)));
  }

  upload(id: string, body: DocumentInput): Promise<SupplierDocument> {
    return firstValueFrom(uploadDocument(this.http, '', { id, body }).pipe(map((r) => r.body)));
  }

  content(id: string, documentId: string): Promise<DocumentContent> {
    return firstValueFrom(getDocument(this.http, '', { id, documentId }).pipe(map((r) => r.body)));
  }

  async delete(id: string, documentId: string): Promise<void> {
    await firstValueFrom(deleteDocument(this.http, '', { id, documentId }));
  }
}
