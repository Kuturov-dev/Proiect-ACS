import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    // Previenește erorile să se propagheze mai departe
    if (error && error.toString) {
      console.error('Error details:', error.toString(), error.stack);
    }
  }

  componentDidMount() {
    // Adaugă handler pentru unhandled promise rejections
    this.rejectionHandler = (event) => {
      console.error('Unhandled promise rejection:', event.reason);
      this.setState({ hasError: true, error: event.reason });
    };
    window.addEventListener('unhandledrejection', this.rejectionHandler);
  }

  componentWillUnmount() {
    // Elimină handler-ele când componenta este demontată
    if (this.rejectionHandler) {
      window.removeEventListener('unhandledrejection', this.rejectionHandler);
    }
    if (this.errorHandler) {
      window.removeEventListener('error', this.errorHandler);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="guest-upload" style={{ 
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div className="error-card">
            <h2>Eroare</h2>
            <p>A apărut o eroare. Te rugăm să reîmprospătezi pagina.</p>
            <button 
              className="btn-primary" 
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              style={{ marginTop: '20px' }}
            >
              Reîmprospătează
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

