import React, { useEffect, useState } from 'react';
import { Text } from 'ink';

interface SpinnerProps {
  type?: 'dots' | 'tool';
}

export const Spinner: React.FC<SpinnerProps> = ({ type = 'dots' }) => {
  const [frame, setFrame] = useState(0);
  
  useEffect(() => {
    const interval = setInterval(() => {
      setFrame(prev => (prev + 1) % 8);
    }, 120);
    
    return () => clearInterval(interval);
  }, []);
  
  if (type === 'tool') {
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧'];
    return <Text color="cyan">{frames[frame]}</Text>;
  }
  
  // Dots spinner with colors
  if (frame === 0 || frame === 6 || frame === 7) {
    return <Text>∙∙∙</Text>;
  } else if (frame === 1 || frame === 5) {
    return <Text><Text color="yellow">●</Text>∙∙</Text>;
  } else if (frame === 2 || frame === 4) {
    return <Text>∙<Text color="cyan">●</Text>∙</Text>;
  } else {
    return <Text>∙∙<Text color="magenta">●</Text></Text>;
  }
};