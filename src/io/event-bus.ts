type EventCallback = (data: any) => void;

class EventBus {
  private listeners: Map<string, EventCallback[]> = new Map();

  emit(event: string, data: any) {
    const callbacks = this.listeners.get(event) || [];
    callbacks.forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.error('Event bus callback error:', error);
      }
    });
  }

  on(event: string, callback: EventCallback) {
    const existing = this.listeners.get(event) || [];
    this.listeners.set(event, [...existing, callback]);
  }

  off(event: string, callback: EventCallback) {
    const existing = this.listeners.get(event) || [];
    this.listeners.set(event, existing.filter(cb => cb !== callback));
  }

  clear() {
    this.listeners.clear();
  }
}

export const eventBus = new EventBus();