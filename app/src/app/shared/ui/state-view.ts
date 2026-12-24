import { Component, input, output } from '@angular/core';
import { IonButton, IonItem, IonLabel, IonList, IonSkeletonText, IonText } from '@ionic/angular';

export type ViewState = 'loading' | 'empty' | 'error' | 'offline';

/** The four states of a data screen that are not content. */
@Component({
  selector: 'app-state-view',
  imports: [IonButton, IonItem, IonLabel, IonList, IonSkeletonText, IonText],
  styles: `
    .message {
      padding: var(--app-space-4);
      text-align: center;
    }
    .short {
      width: 40%;
    }
  `,
  template: `
    @if (state() === 'loading') {
      <ion-list aria-busy="true" aria-label="Loading" i18n-aria-label role="status">
        @for (row of rows; track row) {
          <ion-item>
            <ion-label>
              <ion-skeleton-text [animated]="true" />
              <ion-skeleton-text [animated]="true" class="short" />
            </ion-label>
          </ion-item>
        }
      </ion-list>
    } @else {
      <div class="message" [attr.role]="state() === 'error' ? 'alert' : 'status'">
        <ion-text>
          <p>{{ message() }}</p>
        </ion-text>
        @if (state() !== 'empty') {
          <ion-button (click)="retry.emit()" i18n>Try again</ion-button>
        }
      </div>
    }
  `,
})
export class StateView {
  readonly state = input.required<ViewState>();
  readonly message = input('');
  readonly retry = output<void>();
  protected readonly rows = [1, 2, 3, 4, 5, 6];
}
